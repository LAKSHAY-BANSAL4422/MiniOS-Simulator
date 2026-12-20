#pragma once
#include <algorithm>
#include <iostream>
#include <numeric>
#include <stdexcept>
#include <vector>

namespace memlab {
struct Block {int start,size,owner,used;};
struct Snapshot {int pid,success,failed,free,largest,holes,internal,used;bool accepted;std::vector<Block> map;};
inline int read(int low,int high){int n;if(!(std::cin>>n)||n<low||n>high)throw std::runtime_error("Enter positive sizes and valid allocation settings.");return n;}
inline Snapshot stats(const std::vector<Block>& map,int pid,int success,int failed,bool accepted){
    Snapshot s{pid,success,failed,0,0,0,0,0,accepted,map};
    for(auto b:map)if(!b.owner){s.free+=b.size;s.largest=std::max(s.largest,b.size);++s.holes;}else{s.used+=b.used;s.internal+=b.size-b.used;}
    return s;
}
inline std::vector<Snapshot> simulate(const std::vector<int>& partitions,const std::vector<int>& jobs,int policy,bool fixed,bool compact){
    std::vector<Block> map;int address=0,success=0,failed=0;
    for(int size:partitions){map.push_back({address,size,0,0});address+=size;}
    std::vector<Snapshot> steps{stats(map,0,0,0,true)};
    for(int p=0;p<(int)jobs.size();p++){
        int pick=-1;
        for(int i=0;i<(int)map.size();i++){
            if(map[i].owner||map[i].size<jobs[p])continue;
            if(pick<0||(policy==1&&map[i].size<map[pick].size)||(policy==2&&map[i].size>map[pick].size))pick=i;
            if(policy==0)break;
        }
        if(pick<0)++failed;
        else{
            ++success;auto b=map[pick];
            map[pick]={b.start,fixed?b.size:jobs[p],p+1,jobs[p]};
            if(!fixed&&b.size>jobs[p])map.insert(map.begin()+pick+1,{b.start+jobs[p],b.size-jobs[p],0,0});
        }
        steps.push_back(stats(map,p+1,success,failed,pick>=0));
    }
    if(compact&&!fixed){
        std::vector<Block> packed;int start=0;
        for(auto b:map)if(b.owner){b.start=start;start+=b.size;packed.push_back(b);}
        if(start<address)packed.push_back({start,address-start,0,0});
        steps.push_back(stats(packed,-1,success,failed,true));
    }
    return steps;
}
inline void metrics(const Snapshot& s){
    std::cout<<"{\"success\":"<<s.success<<",\"failed\":"<<s.failed<<",\"free\":"<<s.free<<",\"largest\":"<<s.largest<<",\"holes\":"<<s.holes<<",\"internal\":"<<s.internal<<",\"used\":"<<s.used;
}
}
inline void memory(){
    using namespace memlab;
    int policy=read(0,2),fixed=read(0,1),compact=read(0,1),n=read(1,64);
    std::vector<int> parts(n);for(int& p:parts)p=read(1,1000000);
    int count=read(1,64);std::vector<int> jobs(count);for(int& p:jobs)p=read(1,1000000);
    std::string extra;if(std::cin>>extra)throw std::runtime_error("Unexpected allocation data.");
    auto steps=simulate(parts,jobs,policy,fixed,compact);
    std::cout<<"{\"steps\":[";
    bool first=true;for(auto& s:steps){
        if(!first)std::cout<<',';first=false;metrics(s);
        std::cout<<",\"pid\":"<<s.pid<<",\"accepted\":"<<int(s.accepted)<<",\"map\":[";
        for(size_t i=0;i<s.map.size();i++){auto b=s.map[i];if(i)std::cout<<',';std::cout<<'['<<b.start<<','<<b.size<<','<<b.owner<<','<<b.used<<']';}
        std::cout<<"]}";
    }
    std::cout<<"],\"compare\":[";
    for(int p=0;p<3;p++){if(p)std::cout<<',';metrics(simulate(parts,jobs,p,fixed,compact).back());std::cout<<'}';}
    std::cout<<"]}";
}
