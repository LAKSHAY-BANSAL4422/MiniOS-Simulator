#pragma once
#include <algorithm>
#include <cstdlib>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace disk_lab {
struct Stop { int at; bool service; };
struct Run {
    std::string policy;
    std::vector<Stop> stops;
    int distance=0;
};
inline Run schedule(const std::string& policy, int head, int high, bool right, std::vector<int> requests) {
    Run result{policy, {}};
    auto visit=[&](int cylinder,bool service) {
        result.distance+=std::abs(cylinder-head);
        result.stops.push_back({cylinder,service});
        head=cylinder;
    };
    if(policy=="FCFS"){
        for(int r:requests) visit(r,true);
        return result;
    }
    if(policy=="SSTF"){
        while(!requests.empty()){
            auto best=std::min_element(requests.begin(),requests.end(),[&](int a,int b){
                return std::abs(a-head)<std::abs(b-head);
            });
            visit(*best,true);
            requests.erase(best);
        }
        return result;
    }
    std::vector<int> forward, remaining;
    for(int r:requests){
        if(r==head) visit(r,true);
        else if(right==(r>head)) forward.push_back(r);
        else remaining.push_back(r);
    }
    auto increasing=[&](int a,int b){return right?a<b:a>b;};
    std::sort(forward.begin(),forward.end(),increasing);
    std::sort(remaining.begin(),remaining.end(),increasing);
    for(int r:forward) visit(r,true);
    if(remaining.empty()) return result;
    bool circular=policy=="C-SCAN" || policy=="C-LOOK";
    int boundary=right?high:0;
    if((policy=="SCAN" || policy=="C-SCAN") && head!=boundary) visit(boundary,false);
    if(policy=="C-SCAN" && remaining.front()!=(right?0:high)) visit(right?0:high,false);
    if(!circular) std::reverse(remaining.begin(),remaining.end());
    for(int r:remaining) visit(r,true);
    return result;
}
}
inline void disk(){
    int head,high,direction,count;
    if(!(std::cin>>head>>high>>direction>>count) || high<1 || high>1000000 || head<0 || head>high || (direction!=0 && direction!=1) || count<1 || count>128)
        throw std::invalid_argument("Choose a valid head, direction, upper cylinder and 1 to 128 requests.");
    std::vector<int> q(count);
    for(int& r:q) if(!(std::cin>>r) || r<0 || r>high) throw std::invalid_argument("Every requested cylinder must be inside the configured range.");
    std::string extra;
    if(std::cin>>extra) throw std::invalid_argument("Unexpected extra request.");
    std::cout<<"{\"runs\":[";
    bool first=true;
    for(std::string policy:{"FCFS","SSTF","SCAN","C-SCAN","LOOK","C-LOOK"}){
        auto run=disk_lab::schedule(policy,head,high,direction==1,q);
        if(!first) std::cout<<',';
        first=false;
        std::cout<<"{\"policy\":\""<<policy<<"\",\"distance\":"<<run.distance<<",\"stops\":[";
        for(size_t i=0;i<run.stops.size();i++){
            if(i) std::cout<<',';
            std::cout<<"{\"at\":"<<run.stops[i].at<<",\"service\":"<<(run.stops[i].service?"true":"false")<<'}';
        }
        std::cout<<"]}";
    }
    std::cout<<"]}";
}
