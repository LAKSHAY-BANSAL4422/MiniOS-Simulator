#include <algorithm>
#include <cctype>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <map>
#include <numeric>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

using std::string;
using Row = std::vector<int>;
using Matrix = std::vector<Row>;
using Failure = std::runtime_error;

static string quote(const string& input) {
    std::ostringstream out;
    out << '"';
    for (unsigned char c : input) {
        if (c == '"' || c == '\\') out << '\\' << c;
        else if (c < 32) out << "\\u" << std::hex << std::setfill('0') << std::setw(4) << int(c);
        else out << c;
    }
    return out.str() + '"';
}

template<class T, class F>
static string jsonArray(const T& items, F encode) {
    string out = "[";
    for (const auto& item : items) {
        if (out.size() > 1) out += ",";
        out += encode(item);
    }
    return out + "]";
}
static string numbers(const Row& row) { return jsonArray(row, [](int n){return std::to_string(n);}); }
static string matrix(const Matrix& rows) { return jsonArray(rows, numbers); }
static int integer(std::istream& in, int low, int high, const string& description) {
    int value;
    if (!(in >> value) || value < low || value > high) throw Failure("Invalid " + description);
    return value;
}
static Row readRow(int size) {
    Row row(size);
    for (int& value : row) value = integer(std::cin, 0, 100000, "resource count (0–100000)");
    return row;
}
static bool fits(const Row& need, const Row& work) {
    for (size_t r=0; r<need.size(); ++r) if (need[r] > work[r]) return false;
    return true;
}
struct Analysis {
    Row sequence, unfinished, waiting;
    Matrix work;
    bool complete() const { return unfinished.empty(); }
    string json() const {
        return "{\"sequence\":" + numbers(sequence) + ",\"unfinished\":" + numbers(unfinished) +
               ",\"waiting\":" + numbers(waiting) + ",\"work\":" + matrix(work) + "}";
    }
};
static Analysis analyze(const Matrix& held, const Matrix& wanted, Row available, bool detection) {
    Analysis result;
    result.work.push_back(available);
    std::vector<bool> finished(held.size(), false);
    // Zero-allocation processes cannot participate in a hold-and-wait deadlock.
    for (size_t i=0; i<held.size(); ++i) {
        if (detection && std::all_of(held[i].begin(), held[i].end(), [](int x){return x==0;})) {
            finished[i] = true;
            if (!fits(wanted[i],available)) result.waiting.push_back(int(i));
        }
    }
    for (;;) {
        size_t i = 0;
        while (i < held.size() && (finished[i] || !fits(wanted[i], available))) ++i;
        if (i == held.size()) break;
        finished[i] = true;
        result.sequence.push_back(int(i));
        for (size_t r=0; r<available.size(); ++r) available[r] += held[i][r];
        result.work.push_back(available);
    }
    for (size_t i=0; i<held.size(); ++i) if (!finished[i]) result.unfinished.push_back(int(i));
    return result;
}
static string resources() {
    const int n=integer(std::cin,1,12,"process count (1–12)");
    const int m=integer(std::cin,1,8,"resource type count (1–8)");
    Row available=readRow(m), total=available;
    Matrix held(n), maximum(n), pending(n), need(n,Row(m));
    for (Row& row:held) {
        row=readRow(m);
        for(int r=0;r<m;++r) total[r]+=row[r];
    }
    for(Row& row:maximum) row=readRow(m);
    for(Row& row:pending) row=readRow(m);
    for(int i=0;i<n;++i) for(int r=0;r<m;++r) {
        if(maximum[i][r]<held[i][r]) throw Failure("Maximum claim is below the current allocation for P"+std::to_string(i));
        if(maximum[i][r]>total[r]) throw Failure("A maximum claim exceeds the total instances of its resource");
        need[i][r]=maximum[i][r]-held[i][r];
        if(pending[i][r]>need[i][r]) throw Failure("An outstanding request exceeds its remaining claim");
    }
    int who=integer(std::cin,-1,n-1,"request process");
    string decision, reason;
    if(who>=0) {
        Row request=readRow(m);
        if(!fits(request,need[who])) { decision="Rejected"; reason="The request exceeds the remaining claim."; }
        else if(!fits(request,available)) { decision="Wait"; reason="There are too few available instances."; }
        else {
            Matrix trial=held, residual=need;
            Row free=available;
            for(int r=0;r<m;++r) {trial[who][r]+=request[r]; residual[who][r]-=request[r]; free[r]-=request[r];}
            if(analyze(trial,residual,free,false).complete()) {
                decision="Granted"; reason="A completion sequence exists after the tentative allocation.";
                held=trial; need=residual; available=free;
                for(int r=0;r<m;++r) pending[who][r]=std::max(0,pending[who][r]-request[r]);
            } else { decision="Wait"; reason="The tentative allocation would leave an unsafe state."; }
        }
    }
    string extra;
    if(std::cin>>extra) throw Failure("Unexpected values after the resource configuration");
    return "{\"available\":"+numbers(available)+",\"total\":"+numbers(total)+",\"held\":"+matrix(held)+
        ",\"maximum\":"+matrix(maximum)+",\"need\":"+matrix(need)+",\"pending\":"+matrix(pending)+
        ",\"safety\":"+analyze(held,need,available,false).json()+",\"detection\":"+analyze(held,pending,available,true).json()+
        ",\"decision\":"+quote(decision)+",\"reason\":"+quote(reason)+"}";
}

using Words=std::vector<string>;
static Words tokenize(const string& line) {
    Words words;
    string word;
    char delimiter=0;
    bool active=false;
    for(char c:line) {
        if(delimiter) { if(c==delimiter) delimiter=0; else word+=c; }
        else if(c=='\'' || c=='"') { delimiter=c; active=true; }
        else if(std::isspace(static_cast<unsigned char>(c))) {
            if(active) {words.push_back(word); word.clear(); active=false;}
        } else {word+=c;active=true;}
    }
    if(delimiter) throw Failure("Unclosed quotation mark");
    if(active) words.push_back(word);
    return words;
}
static string parent(const string& path) {
    size_t pos=path.rfind('/');
    return pos==0?"/":path.substr(0,pos);
}
static string basename(const string& path) {return path.substr(path.rfind('/')+1);}
struct Entry {
    bool directory;
    size_t bytes;
    int first=-1;
};
class Disk {
    static constexpr int Free=-2, End=-1;
    int blockSize;
    Row fat;
    std::vector<string> contents;
    std::map<string,Entry> nodes;
    string cwd="/";

    string resolve(const string& input) const {
        if(input.empty() || input.size()>512) throw Failure("Enter a path of 1–512 bytes");
        string path=input[0]=='/'?"/":cwd, part;
        std::istringstream parts(input);
        while(std::getline(parts,part,'/')) {
            if(part.empty()) continue;
            const auto here=nodes.find(path);
            if(here==nodes.end() || !here->second.directory) throw Failure("Parent directory does not exist: "+path);
            if(part==".") continue;
            if(part=="..") {path=parent(path);continue;}
            if(part.size()>100) throw Failure("A path component exceeds 100 bytes");
            path=(path=="/"?path:path+"/")+part;
        }
        if(input.back()=='/' && !at(path).directory) throw Failure("Expected a directory");
        return path;
    }
    const Entry& at(const string& path) const {
        auto it=nodes.find(path);
        if(it==nodes.end()) throw Failure("No such entry: "+path);
        return it->second;
    }
    void vacant(const string& path) const {
        if(nodes.count(path)) throw Failure("Already exists: "+path);
        if(!at(parent(path)).directory) throw Failure("Parent is a file");
    }
    Row chain(const Entry& entry) const {
        Row result;
        for(int block=entry.first;block!=End;block=fat[block]) result.push_back(block);
        return result;
    }
    string readFile(const Entry& entry) const {
        string result;
        result.reserve(entry.bytes);
        for(int block:chain(entry)) result+=contents[block];
        return result;
    }
    void writeFile(const string& path,const string& data) {
        if(!nodes.count(path)) vacant(path);
        else if(at(path).directory) throw Failure("Expected a file");
        Row blocks=nodes.count(path)?chain(at(path)):Row{};
        const size_t count=(data.size()+blockSize-1)/blockSize;
        for(size_t i=0;blocks.size()<count && i<fat.size();++i) if(fat[i]==Free) blocks.push_back(int(i));
        if(blocks.size()<count) throw Failure("Disk full. File contents and allocation preserved.");
        for(size_t i=count;i<blocks.size();++i) {fat[blocks[i]]=Free;contents[blocks[i]].clear();}
        blocks.resize(count);
        for(size_t i=0;i<count;++i) {
            fat[blocks[i]]=i+1<count?blocks[i+1]:End;
            contents[blocks[i]]=data.substr(i*blockSize,blockSize);
        }
        nodes[path]={false,data.size(),blocks.empty()?End:blocks[0]};
    }
    void format() {
        std::fill(fat.begin(),fat.end(),Free);
        std::fill(contents.begin(),contents.end(),string{});
        nodes.clear(); nodes["/"]={true,0,End}; cwd="/";
    }
public:
    Disk(int capacity,int size):blockSize(size),fat(capacity,Free),contents(capacity) { format(); }
    string command(const Words& w) {
        if(w.empty()) return "";
        const string& cmd=w.front();
        auto args=[&](int min,int max,const string& usage){
            if(int(w.size())<min+1 || int(w.size())>max+1) throw Failure("Usage: "+usage);
        };
        if(cmd=="help") { args(0,0,"help");return "pwd, ls [dir], cd dir, tree [dir], mkdir dir, rmdir dir, touch file, write file text, cat file, rm file, cp file dest, mv path dest, df, stat path, format, clear, help. Quote names containing spaces."; }
        if(cmd=="pwd") {args(0,0,"pwd");return cwd;}
        if(cmd=="format") {args(0,0,"format");format();return "Virtual disk formatted.";}
        if(cmd=="df") {
            args(0,0,"df");int free=int(std::count(fat.begin(),fat.end(),Free));
            return std::to_string(free)+" of "+std::to_string(fat.size())+" blocks free ("+std::to_string(free*blockSize)+" bytes).";
        }
        if(cmd=="ls" || cmd=="tree") {
            args(0,1,cmd+" [directory]");
            string path=w.size()>1?resolve(w[1]):cwd;
            if(!at(path).directory) throw Failure("Expected a directory");
            string out=cmd=="tree"?path+"\n":"";
            string prefix=path=="/"?"/":path+"/";
            for(const auto& pair:nodes) {
                const string& p=pair.first;
                if(p==path || p.find(prefix)!=0) continue;
                if(cmd=="ls" && parent(p)!=path) continue;
                string relative=p.substr(prefix.size());
                if(cmd=="tree") out+=string(std::count(relative.begin(),relative.end(),'/')*2,' ');
                out+=basename(p)+(pair.second.directory?"/":"")+"\n";
            }
            return out.empty()?"(empty directory)":out.substr(0,out.size()-1);
        }
        if(cmd=="clear") {args(0,0,"clear");return "";}
        if(cmd=="write") args(2,10000,"write file text");
        else if(cmd=="cp" || cmd=="mv") args(2,2,cmd+" source destination");
        else if(cmd=="cd" || cmd=="mkdir" || cmd=="touch" || cmd=="cat" || cmd=="rm" || cmd=="rmdir" || cmd=="stat") args(1,1,cmd+" path");
        else throw Failure("Unknown command: "+cmd+". Type help for commands.");
        string path=resolve(w[1]);
        if(cmd=="mkdir") {vacant(path);nodes[path]={true,0,End};return "Created "+path;}
        if(cmd=="touch") {
            if(!nodes.count(path)) writeFile(path,"");
            else if(at(path).directory) throw Failure("Expected a file");
            return "Touched "+path;
        }
        if(cmd=="write") {
            string data=w[2];for(size_t i=3;i<w.size();++i) data+=" "+w[i];
            writeFile(path,data);return "Wrote "+std::to_string(data.size())+" bytes to "+path;
        }
        const Entry entry=at(path);
        if(cmd=="cd") {if(!entry.directory) throw Failure("Expected a directory");cwd=path;return cwd;}
        if(cmd=="cat") {if(entry.directory) throw Failure("Expected a file");return readFile(entry);}
        if(cmd=="stat") return path+(entry.directory?"  directory":"  file, "+std::to_string(entry.bytes)+" bytes, blocks "+numbers(chain(entry)));
        if(cmd=="rm") {
            if(entry.directory) throw Failure("Use rmdir for an empty directory");
            for(int block:chain(entry)) {fat[block]=Free; contents[block].clear();}
            nodes.erase(path); return "Removed "+path;
        }
        if(cmd=="rmdir") {
            if(!entry.directory) throw Failure("Expected a directory");
            if(path=="/" || path==cwd) throw Failure("Cannot remove the root or current directory");
            auto next=nodes.upper_bound(path+"/");
            if(next!=nodes.end() && next->first.find(path+"/")==0) throw Failure("Directory is not empty");
            nodes.erase(path);return "Removed "+path;
        }
        string dest=resolve(w[2]);
        if(nodes.count(dest) && at(dest).directory) dest+=(dest=="/"?"":"/")+basename(path);
        vacant(dest);
        if(cmd=="cp") {
            if(entry.directory) throw Failure("cp expects a file");
            writeFile(dest,readFile(entry));return "Copied to "+dest;
        }
        if(path=="/" || dest.find(path+"/")==0) throw Failure("Cannot move a directory into its own tree");
        std::map<string,Entry> relocated;
        for(auto it=nodes.begin();it!=nodes.end();) {
            if(it->first==path || it->first.find(path+"/")==0) {
                relocated[dest+it->first.substr(path.size())]=it->second;
                it=nodes.erase(it);
            } else ++it;
        }
        nodes.insert(relocated.begin(),relocated.end());
        if(cwd==path || cwd.find(path+"/")==0) cwd=dest+cwd.substr(path.size());
        return "Moved to "+dest;
    }
    string json() const {
        return "\"cwd\":"+quote(cwd)+",\"blockSize\":"+std::to_string(blockSize)+",\"fat\":"+numbers(fat)+",\"entries\":"+
            jsonArray(nodes,[&](const auto& pair){
                const Entry& e=pair.second;
                return "{\"path\":"+quote(pair.first)+",\"dir\":"+(e.directory?"true":"false")+",\"size\":"+
                    std::to_string(e.bytes)+",\"blocks\":"+numbers(chain(e))+"}";
            });
    }
};
static string filesystem() {
    int count=integer(std::cin,1,256,"disk block count (1–256)");
    int bytes=integer(std::cin,1,4096,"block size (1–4096)");
    Disk disk(count,bytes);
    string line;
    std::getline(std::cin,line);
    if(line.find_first_not_of(" \t\r")!=string::npos) throw Failure("Unexpected disk configuration");
    std::vector<string> transcript;
    int commands=0;
    while(std::getline(std::cin,line)) {
        if(++commands>512 || line.size()>8192) throw Failure("Session limit: 512 commands, 8192 bytes per command");
        if(!line.empty() && line.back()=='\r') line.pop_back();
        if(line.empty()) continue;
        string output;
        bool error=false;
        try {
            auto words=tokenize(line);
            output=disk.command(words);
            if(words.size()==1 && words[0]=="clear") {transcript.clear();continue;}
        } catch(const Failure& e) {output=e.what();error=true;}
        transcript.push_back("{\"command\":"+quote(line)+",\"output\":"+quote(output)+",\"error\":"+(error?"true":"false")+"}");
    }
    return "{"+disk.json()+",\"log\":"+jsonArray(transcript,[](const string& x){return x;})+"}";
}
int main(int argc,char** argv) {
    try {
        if(argc!=2) throw Failure("Select a resource laboratory");
        string route=argv[1], result;
        if(route=="deadlock") result=resources();
        else if(route=="files") result=filesystem();
        else throw Failure("Unknown resource laboratory");
        std::cout<<result<<"\n";
    } catch(const std::exception& e) {std::cout<<"{\"error\":"<<quote(e.what())<<"}\n";}
}
