#include <algorithm>
#include <cctype>
#include <deque>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
using namespace std;

using Row = vector<string>;
struct Frame {
    string event;
    vector<Row> facts, cells, rows;
    Row columns;
};
string json(const string& value) {
    string out = "\"";
    for (unsigned char c : value) {
        if (c == '"' || c == '\\') out += '\\';
        if (c >= 32) out += static_cast<char>(c);
    }
    return out + '"';
}
template<class T> string json(const vector<T>& items) {
    string out = "[";
    for (const auto& item : items) { if (out.size() > 1) out += ","; out += json(item); }
    return out + "]";
}
string json(const Frame& f) {
    return "{\"event\":" + json(f.event) + ",\"facts\":" + json(f.facts) +
        ",\"cells\":" + json(f.cells) + ",\"columns\":" + json(f.columns) + ",\"rows\":" + json(f.rows) + "}";
}
void require(bool ok, const string& message) { if (!ok) throw runtime_error(message); }
int number(const string& s, int lo, int hi) {
    require(!s.empty() && s.size() < 9 && all_of(s.begin(), s.end(), [](char c){return c >= '0' && c <= '9';}), "Expected a whole number.");
    int v = stoi(s);
    require(v >= lo && v <= hi, "Expected a value from " + to_string(lo) + " to " + to_string(hi) + ".");
    return v;
}
void count(const Row& args, size_t n) { require(args.size() == n, "Wrong number of arguments for " + args[0] + "."); }
string join(const Row& items, string sep = ", ") {
    string s;
    for (const auto& item : items) { if (!s.empty()) s += sep; s += item; }
    return s.empty() ? "None" : s;
}
bool has(const Row& r, const string& val) { return find(r.begin(),r.end(),val)!=r.end(); }
void validName(const string& s) {
    require(!s.empty() && s.size() <= 24, "Use identifiers of 1 to 24 characters.");
}
struct Thread { int id,pc=0,acc=0; bool done=false; };
struct Process {
    string id,name,state="New"; int arrival,burst,priority,memory,used=0,active=0;
    vector<Thread> threads;
};
class Processes {
    vector<Process> items;
    int clock=0,changes=0;
    string cpu,last;
    Process& findP(const string& id) {
        for(auto& p:items) if(p.id==id) return p;
        throw runtime_error("Unknown process " + id + ".");
    }
    void admit() { for(auto& p:items) if(p.state=="New" && p.arrival<=clock) p.state="Ready"; }
    void finish(Process& p) { p.state="Terminated"; for(auto& t:p.threads)t.done=true; if(cpu==p.id)cpu.clear(); }
    void nextThread(Process& p) {
        for(size_t i=0;i<p.threads.size();i++) {
            p.active=(p.active+1)%p.threads.size();
            if(!p.threads[p.active].done) return;
        }
        finish(p);
    }
public:
    string act(const Row& a) {
        string op=a[0];
        if(op=="create") {
            count(a,8); validName(a[1]);validName(a[2]);
            for(auto& p:items) require(p.id!=a[1],"PID already exists.");
            require(items.size()<32,"Limit is 32 processes.");
            Process p; p.id=a[1]; p.name=a[2]; p.arrival=number(a[3],0,10000); p.burst=number(a[4],1,10000);
            p.priority=number(a[5],0,99); p.memory=number(a[6],1,65536); int n=number(a[7],1,16);
            for(int i=0;i<n;i++) p.threads.push_back({i+1});
            items.push_back(p); return p.id+" created with a new PCB and "+to_string(n)+" thread(s).";
        }
        if(op=="admit"){count(a,1);admit();return "Admitted all processes whose arrival time has been reached.";}
        if(op=="tick"){
            count(a,1);admit();clock++;
            if(cpu.empty()){admit();return "CPU idle for one tick.";}
            auto& p=findP(cpu);auto& t=p.threads[p.active];++p.used;++t.pc;t.acc+=t.id;
            string msg=p.id+" / T"+to_string(t.id)+" executed one instruction.";
            if(p.used==p.burst){finish(p);msg+=" Burst complete. Process terminated.";}
            else nextThread(p);
            admit();return msg;
        }
        require(a.size()>=2,"A PID is required.");auto& p=findP(a[1]);
        require(p.state!="Terminated","Process has terminated.");
        if(op=="dispatch"){
            count(a,2);admit();require(p.state=="Ready","Only a ready process can be dispatched.");
            string old=cpu;
            if(!cpu.empty())findP(cpu).state="Ready";
            if(!last.empty() && last!=p.id) changes++;
            cpu=p.id;last=cpu;p.state="Running";
            return (old.empty()?"CPU dispatch. ":"Saved "+old+" context. ")+"Restored "+cpu+" / T"+to_string(p.threads[p.active].id)+" at PC "+to_string(p.threads[p.active].pc)+".";
        }
        if(op=="block"){count(a,2);require(cpu==p.id,"Only the running process can start I/O.");cpu.clear();p.state="Waiting";return p.id+" saved its context and blocked for I/O.";}
        if(op=="wake"){count(a,2);require(p.state=="Waiting","Process is not waiting for I/O.");p.state="Ready";return p.id+" completed I/O and returned to Ready.";}
        if(op=="terminate"){count(a,2);finish(p);return p.id+" and its threads terminated.";}
        if(op=="spawn"){count(a,2);require(p.threads.size()<16,"Thread limit reached.");p.threads.push_back({int(p.threads.size()+1)});return "Created T"+to_string(p.threads.back().id)+" in "+p.id+".";}
        if(op=="endthread"){count(a,3);int t=number(a[2],1,p.threads.size())-1;require(!p.threads[t].done,"Thread already terminated.");p.threads[t].done=true;if(t==p.active)nextThread(p);return p.id+" / T"+a[2]+" terminated.";}
        throw runtime_error("Unknown process operation.");
    }
    Frame view() const {
        Frame f;f.facts={{"Clock",to_string(clock)},{"CPU",cpu.empty()?"Idle":cpu},{"Process switches",to_string(changes)}};
        f.columns={"PID","Name","State","Arrival","Burst","Priority","Remaining","Memory","TCB · state / PC / ACC"};
        for(string state:{"New","Ready","Running","Waiting","Terminated"}){Row ids;for(auto& p:items)if(p.state==state)ids.push_back(p.id);f.cells.push_back({state,join(ids)});}
        for(auto& p:items){Row ts;for(auto& t:p.threads){string st=t.done?"Terminated":p.state=="Running" && p.threads[p.active].id!=t.id?"Ready":p.state;ts.push_back("T"+to_string(t.id)+" "+st+" / "+to_string(t.pc)+" / "+to_string(t.acc));}
            f.rows.push_back({p.id,p.name,p.state,to_string(p.arrival),to_string(p.burst),to_string(p.priority),to_string(p.burst-p.used),to_string(p.memory)+" KiB",join(ts," · ")});}
        return f;
    }
};
class Channel {
    string mode, shared;
    struct Message {string from,to,text;};
    deque<Message> q;
    string writer,reader;
    map<string,string> local;
    int sent=0,received=0;
public:
    Channel(string m,string w,string r):mode(m),writer(w),reader(r){validName(w);validName(r);require(w!=r,"Choose distinct endpoints.");}
    string act(const Row& a) {
        auto op=a[0];require(a.size()>=2,"A process identifier is required.");validName(a[1]);
        string who=a[1];
        if(mode=="shared") {
            if(op=="read"){count(a,2);local[who]=shared;received++;return who+" read "+(shared.empty()?"an empty region":shared)+" into its local context.";}
            if(op=="write"){require(a.size()>=3,"Write requires a value.");shared=join(Row(a.begin()+2,a.end())," ");sent++;return who+" wrote the shared region.";}
            if(op=="increment"){count(a,2);require(local.count(who),"Read the counter before incrementing.");shared=to_string(number(local[who],0,1000000)+1);sent++;return who+" wrote cached value + 1. Current shared value is "+shared+".";}
        } else {
            if(op=="send"){
                size_t start=mode=="pipe"?2:3;require(a.size()>start,"Send requires message data.");
                require(mode!="pipe"||who==writer,"The pipe has only one writable endpoint.");
                string dest=mode=="pipe"?reader:a[2];validName(dest);
                string payload=join(Row(a.begin()+start,a.end())," ");
                if(mode=="pipe")require(all_of(payload.begin(),payload.end(),[](unsigned char c){return c<128;}),"This byte-stream exercise accepts ASCII text.");
                q.push_back({who,dest,payload});sent++;
                return who+" sent data to "+dest+".";
            }
            if(op=="receive"){
                if(mode=="pipe"){
                    require(who==reader,"The pipe has only one readable endpoint.");
                    require(a.size()==2||a.size()==3,"Use receive endpoint [byteCount].");
                    int limit=a.size()==3?number(a[2],1,65536):q.empty()?0:int(q.front().text.size());
                    if(q.empty())return who+" polled the empty pipe.";
                    string data;
                    while(limit>0 && !q.empty()){
                        auto& front=q.front().text;
                        int n=min(limit,int(front.size()));
                        data+=front.substr(0,n);front.erase(0,n);limit-=n;
                        if(front.empty())q.pop_front();
                    }
                    ++received;local[who]=data;
                    return who+" read "+to_string(data.size())+" byte(s): "+data;
                }
                count(a,2);
                auto it=find_if(q.begin(),q.end(),[&](const Message& m){return m.to==who;});
                if(it==q.end())return who+" polled the channel. No data was available.";
                string msg=who+" received “"+it->text+"” from "+it->from+".";local[who]=it->text;q.erase(it);received++;return msg;
            }
        }
        throw runtime_error("Operation unavailable on this IPC mechanism.");
    }
    Frame view()const{
        Frame f;f.facts={{"Writes / sends",to_string(sent)},{"Reads / deliveries",to_string(received)}};
        if(mode=="shared")f.cells={{"Shared region",shared.empty()?"Empty":shared}};
        else {
            size_t bytes=0;for(auto& m:q)bytes+=m.text.size();
            f.cells={{mode=="pipe"?"Write endpoint":"Senders",mode=="pipe"?writer:"Addressed send"},{mode=="pipe"?"Buffered bytes":"Buffered messages",to_string(mode=="pipe"?bytes:q.size())},{mode=="pipe"?"Read endpoint":"Receivers",mode=="pipe"?reader:"FIFO per recipient"}};
            f.columns={"Position","From","To","Payload"};for(auto& m:q)f.rows.push_back({to_string(f.rows.size()+1),m.from,m.to,m.text});
        }
        for(auto& p:local)f.cells.push_back({p.first+" · last read",p.second.empty()?"Empty":p.second});return f;
    }
};

class Synchronization {
    string mode,owner,policy;
    int capacity,permits,used=0,served=0,turned=0,serial=0;
    Row wait,readers,buffer,producers,consumers;
    vector<pair<string,string>> rw;
    vector<int> forks=vector<int>(5,-1), held=vector<int>(5,0);
    void promote(){
        if(!owner.empty())return;
        while(!rw.empty()){
            auto next=rw.front();
            if(next.first=="write"){
                if(!readers.empty())break;
                owner=next.second;rw.erase(rw.begin());break;
            }
            readers.push_back(next.second);rw.erase(rw.begin());
        }
    }
    string take(const Row& a){
        count(a,2);int p=number(a[1],1,5)-1;
        if(a[0]=="release"){
            require(held[p]==2,"Both forks are needed before finishing a meal.");
            for(auto& fork:forks)if(fork==p)fork=-1;held[p]=0;served++;
            return "Philosopher "+a[1]+" finished eating and returned both forks.";
        }
        require(a[0]=="take","Use take or release.");require(held[p]<2,"Both forks already held.");
        int left=p,right=(p+1)%5;
        if(policy=="ordered" && left>right)swap(left,right);
        int fork=held[p]?right:left;
        if(forks[fork]!=-1){hungry[p]=true;return "Philosopher "+a[1]+" waits for fork "+to_string(fork+1)+".";}
        forks[fork]=p;++held[p];hungry[p]=false;
        return "Philosopher "+a[1]+" acquired fork "+to_string(fork+1)+(held[p]==2?" and began eating.":".");
    }
    vector<bool> hungry=vector<bool>(5,false);
public:
    Synchronization(string m,int n,string p):mode(m),policy(p),capacity(n),permits(n){}
    string act(const Row& a){
        string op=a[0];
        if(mode=="philosophers")return take(a);
        if(mode=="barber" && op=="finish"){
            count(a,1);require(!owner.empty(),"Barber is sleeping.");string msg=owner+" completed service.";served++;owner.clear();
            if(!wait.empty()){owner=wait.front();wait.erase(wait.begin());msg+=" "+owner+" took the barber chair.";}return msg;
        }
        count(a,2);string who=a[1];validName(who);
        if(mode=="mutex" || mode=="semaphore"){
            if(op=="acquire"){
                require(!has(wait,who),"Actor already waiting.");
                if(mode=="mutex")require(owner!=who,"Mutex is non-recursive.");
                if(!permits){wait.push_back(who);return who+" blocked waiting for a permit.";}
                --permits;if(mode=="mutex")owner=who;return who+" acquired a permit.";
            }
            if(op=="release"){
                if(mode=="mutex")require(owner==who,"Only the mutex owner can unlock.");
                if(!wait.empty()){string next=wait.front();wait.erase(wait.begin());if(mode=="mutex")owner=next;return who+" released a permit. "+next+" acquired it.";}
                require(permits<capacity,"Semaphore already at configured capacity.");
                ++permits;owner.clear();return who+" released a permit.";
            }
        }
        if(mode=="buffer"){
            require(!has(producers,who)&&!has(consumers,who),"Actor already blocked.");
            if(op=="produce"){
                if(int(buffer.size())==capacity){producers.push_back(who);return who+" blocked on the empty-slot semaphore.";}
                string item="Item "+to_string(++serial);buffer.push_back(item);
                if(!consumers.empty()){string next=consumers.front();consumers.erase(consumers.begin());buffer.erase(buffer.begin());served++;return who+" produced "+item+". "+next+" woke and consumed it.";}
                return who+" produced "+item+".";
            }
            if(op=="consume"){
                if(buffer.empty()){consumers.push_back(who);return who+" blocked on the full-slot semaphore.";}
                string item=buffer.front();buffer.erase(buffer.begin());served++;
                if(!producers.empty()){string next=producers.front();producers.erase(producers.begin());buffer.push_back("Item "+to_string(++serial));return who+" consumed "+item+". "+next+" filled the released slot.";}
                return who+" consumed "+item+".";
            }
        }
        if(mode=="rw"){
            if(op=="read"||op=="write"){
                require(who!=owner && !has(readers,who) && none_of(rw.begin(),rw.end(),[&](auto& p){return p.second==who;}),"Actor already active or waiting.");
                rw.push_back({op,who});promote();return who+(owner==who?" obtained exclusive write access.":has(readers,who)?" obtained shared read access.":" queued in arrival order.");
            }
            if(op=="release"){
                auto it=find(readers.begin(),readers.end(),who);
                require(who==owner||it!=readers.end(),"Actor does not hold access.");
                if(who==owner){owner.clear();used++;}else readers.erase(it);promote();return who+" released access. Eligible waiters were admitted.";
            }
        }
        if(mode=="barber" && op=="arrive"){
            require(owner!=who && !has(wait,who),"Customer is already in the shop.");
            if(owner.empty()){owner=who;return who+" woke the barber and began service.";}
            if(int(wait.size())==capacity){turned++;return who+" left because every waiting chair was occupied.";}
            wait.push_back(who);return who+" took a waiting chair.";
        }
        throw runtime_error("Unknown synchronization operation.");
    }
    Frame view()const{
        Frame f;
        if(mode=="mutex" || mode=="semaphore"){
            f.facts={{"Permits",to_string(permits)},{"Capacity",to_string(capacity)},{"Blocked",to_string(wait.size())}};
            f.cells={{mode=="mutex"?"Critical section":"Permits in use",mode=="mutex"?(owner.empty()?"Vacant":owner):to_string(capacity-permits)},{"FIFO waiters",join(wait)}};
        }
        if(mode=="buffer"){
            f.facts={{"Empty semaphore",to_string(capacity-buffer.size())},{"Full semaphore",to_string(buffer.size())},{"Consumed",to_string(served)},{"Mutex","Released"}};
            for(int i=0;i<capacity;i++)f.cells.push_back({"Slot "+to_string(i+1),i<int(buffer.size())?buffer[i]:"Empty"});
            f.columns={"Wait queue","Actors"};f.rows={{"Producers",join(producers)},{"Consumers",join(consumers)}};
        }
        if(mode=="rw"){
            f.facts={{"Readers",to_string(readers.size())},{"Data version",to_string(used)},{"Waiting",to_string(rw.size())}};
            f.cells={{"Shared read access",join(readers)},{"Exclusive write access",owner.empty()?"Vacant":owner}};
            f.columns={"Arrival order","Actor","Access requested"};for(auto& p:rw)f.rows.push_back({to_string(f.rows.size()+1),p.second,p.first});
        }
        if(mode=="philosophers"){
            bool stuck=all_of(held.begin(),held.end(),[](int h){return h==1;});
            f.facts={{"Fork policy",policy=="ordered"?"Lowest number first":"Left fork first"},{"Table",stuck?"Deadlocked":"Progress possible"},{"Meals",to_string(served)}};
            f.columns={"Fork","Owner"};
            for(int i=0;i<5;i++){
                f.cells.push_back({"Philosopher "+to_string(i+1),held[i]==2?"Eating":held[i]||hungry[i]?"Hungry":"Thinking"});
                f.rows.push_back({to_string(i+1),forks[i]==-1?"Available":"Philosopher "+to_string(forks[i]+1)});
            }
        }
        if(mode=="barber"){
            f.facts={{"Barber",owner.empty()?"Sleeping":"Working"},{"Served",to_string(served)},{"Left shop",to_string(turned)}};
            f.cells={{"Barber chair",owner.empty()?"Vacant":owner}};for(int i=0;i<capacity;i++)f.cells.push_back({"Waiting chair "+to_string(i+1),i<int(wait.size())?wait[i]:"Vacant"});
        }
        return f;
    }
};
Row tokens(string line){
    istringstream input(line);Row out;string word;
    while(input>>word)out.push_back(word);
    return out;
}
template<class Lab>void execute(Lab lab){
    vector<Frame> frames{lab.view()};frames.back().event="Initial state.";
    string line;int step=0;
    while(getline(cin,line)){
        require(line.size()<=512,"Instruction too long.");auto a=tokens(line);if(a.empty())continue;
        require(++step<=128,"Use at most 128 instructions.");
        try{
            string event=lab.act(a);
            auto f=lab.view();f.event=event;frames.push_back(f);
        }catch(const exception& e){throw runtime_error("Step "+to_string(step)+" ("+a[0]+"): "+e.what());}
    }
    cout<<"{\"frames\":"<<json(frames)<<"}";
}
int main(int argc,char** argv){
    try{
        require(argc==2,"Provide one laboratory name.");string lab=argv[1];
        string header;getline(cin,header);auto args=tokens(header);
        if(lab=="process"){require(args==Row{"process"},"Expected process configuration.");execute(Processes());}
        else if(lab=="ipc"){
            require(args.size()==3 && has({"pipe","shared","queue"},args[0]),"Expected a mechanism and two endpoint names.");
            execute(Channel(args[0],args[1],args[2]));
        }else if(lab=="sync"){
            require(args.size()==3 && has({"mutex","semaphore","buffer","rw","philosophers","barber"},args[0]),"Invalid synchronization configuration.");
            int n=number(args[1],1,16);if(args[0]=="mutex")n=1;
            require(args[2]=="ordered"||args[2]=="left","Choose ordered or left fork acquisition.");
            execute(Synchronization(args[0],n,args[2]));
        }else throw runtime_error("Unknown laboratory.");
    }catch(const exception& e){cout<<"{\"error\":"<<json(e.what())<<"}";return 1;}
}
