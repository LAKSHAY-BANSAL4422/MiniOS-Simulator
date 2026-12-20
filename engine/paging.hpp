#pragma once
#include <algorithm>
#include <iostream>
#include <stdexcept>
#include <vector>

namespace vmlab {
inline int read(int low,int high){
    int n;
    if(!(std::cin>>n)||n<low||n>high) throw std::runtime_error("Check page numbers, page size, frame count and reference length.");
    return n;
}
struct FrameStep {int page,slot,victim,hits,hand; bool hit; std::vector<int> frames,bits;};
inline std::vector<FrameStep> simulate(const std::vector<int>& refs,int capacity,int policy){
    std::vector<int> frames(capacity,-1),bits(capacity),last(capacity,-1);
    std::vector<FrameStep> steps;
    int hand=0,hits=0;
    for(int t=0;t<(int)refs.size();++t){
        int page=refs[t];
        auto found=std::find(frames.begin(),frames.end(),page);
        bool hit=found!=frames.end();
        int slot=0,victim=-1;
        if(hit){slot=int(found-frames.begin());++hits;}
        else{
            auto free=std::find(frames.begin(),frames.end(),-1);
            if(free!=frames.end())slot=int(free-frames.begin());
            else if(policy==0)slot=hand;
            else if(policy==1)slot=int(std::min_element(last.begin(),last.end())-last.begin());
            else if(policy==2){
                int far=-1;
                for(int i=0;i<capacity;i++){
                    int next=int(std::find(refs.begin()+t+1,refs.end(),frames[i])-refs.begin());
                    if(next>far){far=next;slot=i;}
                }
            }else{
                while(bits[hand]){bits[hand]=0;hand=(hand+1)%capacity;}
                slot=hand;
            }
            victim=frames[slot];frames[slot]=page;
            if(policy==0||policy==3)hand=(slot+1)%capacity;
        }
        bits[slot]=1;last[slot]=t;
        steps.push_back({page,slot,victim,hits,hand,hit,frames,bits});
    }
    return steps;
}
inline void array(const std::vector<int>& v){std::cout<<'[';for(size_t i=0;i<v.size();++i){if(i)std::cout<<',';std::cout<<v[i];}std::cout<<']';}
}
inline void paging(){
    using namespace vmlab;
    int policy=read(0,3),capacity=read(1,32),size=read(1,65536),n=read(1,128);
    std::vector<int> refs(n);
    for(int& p:refs)p=read(0,65535);
    std::string extra;if(std::cin>>extra)throw std::runtime_error("Unexpected page reference.");
    auto steps=simulate(refs,capacity,policy);
    std::cout<<"{\"steps\":[";
    for(int i=0;i<n;i++){
        auto& s=steps[i];if(i)std::cout<<',';
        std::cout<<"{\"page\":"<<s.page<<",\"slot\":"<<s.slot<<",\"victim\":"<<s.victim<<",\"hits\":"<<s.hits<<",\"hit\":"<<int(s.hit)<<",\"hand\":"<<s.hand<<",\"base\":"<<(long long)s.slot*size<<",\"frames\":";array(s.frames);std::cout<<",\"bits\":";array(s.bits);std::cout<<'}';
    }
    std::cout<<"],\"compare\":[";
    for(int p=0;p<4;p++){if(p)std::cout<<',';std::cout<<simulate(refs,capacity,p).back().hits;}
    std::cout<<"]}";
}
