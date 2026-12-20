#pragma once
#include <algorithm>
#include <deque>
#include <iostream>
#include <numeric>
#include <set>
#include <stdexcept>
#include <tuple>
#include <vector>

namespace cpulab {
struct Job { int id, arrival, burst, priority, queue; };
struct Slice { int id, start, end; };
struct Report {
    std::vector<Slice> timeline;
    std::vector<int> start, finish;
    double wait = 0, turnaround = 0, response = 0, utilization = 0;
};
inline int number(int min, int max) {
    int n;
    if (!(std::cin >> n) || n < min || n > max)
        throw std::runtime_error("CPU configuration contains an invalid integer.");
    return n;
}
inline Report simulate(const std::vector<Job>& jobs, int policy, int quantum,
                       bool preempt, bool highNumber, int foregroundRR, int backgroundRR) {
    const int n = static_cast<int>(jobs.size());
    Report r;
    r.start.assign(n,-1);
    r.finish.assign(n,-1);
    std::vector<int> remaining, sliceUsed(n), order(n);
    std::iota(order.begin(), order.end(), 0);
    std::stable_sort(order.begin(), order.end(), [&](int a,int b){return jobs[a].arrival < jobs[b].arrival;});
    for (auto j:jobs) remaining.push_back(j.burst);
    std::deque<int> ready[2];
    int time = 0, next = 0, done = 0, active = -1, busy = 0;
    auto level = [&](int i){return policy == 5 ? jobs[i].queue : 0;};
    auto admit = [&](){
        while (next<n && jobs[order[next]].arrival<=time) {
            int i = order[next++];
            ready[level(i)].push_back(i);
        }
    };
    auto append = [&](int id, int end, bool dispatched){
        if (!dispatched && !r.timeline.empty() && r.timeline.back().id == id)
            r.timeline.back().end = end;
        else r.timeline.push_back({id,time,end});
        time = end;
    };
    auto rank = [&](int i){
        int score = 0;
        if (policy==1) score = jobs[i].burst;
        if (policy==2) score = remaining[i];
        if (policy==4) score = highNumber ? -jobs[i].priority : jobs[i].priority;
        return std::make_tuple(score,jobs[i].arrival,i);
    };
    while (done<n) {
        admit();
        if (active>=0) {
            if (policy==5 && level(active)==1 && !ready[0].empty()) {
                ready[1].push_front(active);
                active = -1;
            } else if ((policy==2 || (policy==4 && preempt)) && !ready[0].empty()) {
                auto best = std::min_element(ready[0].begin(),ready[0].end(),[&](int a,int b){return rank(a)<rank(b);});
                if (rank(*best)<rank(active)) {
                    ready[0].push_back(active);
                    active = -1;
                }
            }
        }
        bool dispatched = active < 0;
        if (dispatched) {
            auto& queue = ready[ready[0].empty()?1:0];
            if (queue.empty()) {append(0,jobs[order[next]].arrival,true); continue;}
            auto pick = queue.begin();
            if (policy==1 || policy==2 || policy==4)
                pick = std::min_element(queue.begin(),queue.end(),[&](int a,int b){return rank(a)<rank(b);});
            active = *pick;
            queue.erase(pick);
            if (r.start[active]<0) r.start[active] = time;
        }
        append(jobs[active].id,time+1,dispatched);
        ++busy;
        --remaining[active];
        ++sliceUsed[active];
        if (!remaining[active]) {
            r.finish[active] = time;
            active = -1;
            ++done;
        } else if ((policy==3 || (policy==5 && (level(active)==0 ? foregroundRR : backgroundRR))) && sliceUsed[active]>=quantum) {
            admit();
            ready[level(active)].push_back(active);
            sliceUsed[active] = 0;
            active = -1;
        }
    }
    for (int i=0;i<n;++i) {
        int turn = r.finish[i]-jobs[i].arrival;
        r.turnaround += turn;
        r.wait += turn-jobs[i].burst;
        r.response += r.start[i]-jobs[i].arrival;
    }
    r.turnaround /= n; r.wait /= n; r.response /= n;
    r.utilization = 100.0*busy/time;
    return r;
}
}
inline void cpu() {
    using namespace cpulab;
    int policy=number(0,5), quantum=number(1,100), preempt=number(0,1), high=number(0,1);
    int fg=number(0,1), bg=number(0,1), n=number(1,32);
    std::vector<Job> jobs;
    std::set<int> ids;
    for (int i=0;i<n;++i) {
        Job j{number(1,9999),number(0,1000),number(1,100),number(0,99),number(0,1)};
        if (!ids.insert(j.id).second) throw std::runtime_error("Process IDs must be unique.");
        jobs.push_back(j);
    }
    std::string trailing;
    if (std::cin >> trailing) throw std::runtime_error("Unexpected CPU configuration values.");
    std::vector<Report> reports;
    for (int i=0;i<6;++i) reports.push_back(simulate(jobs,i,quantum,preempt,high,fg,bg));
    auto& r=reports[policy];
    std::cout<<"{\"timeline\":[";
    for (size_t k=0;k<r.timeline.size();++k) {
        auto s=r.timeline[k];
        if(k) std::cout<<',';
        std::cout<<'['<<s.id<<','<<s.start<<','<<s.end<<']';
    }
    std::cout<<"],\"processes\":[";
    for (int i=0;i<n;++i) {
        if(i) std::cout<<',';
        int turn=r.finish[i]-jobs[i].arrival;
        std::cout<<'['<<jobs[i].id<<','<<r.finish[i]<<','<<turn<<','<<turn-jobs[i].burst<<','<<r.start[i]-jobs[i].arrival<<']';
    }
    std::cout<<"],\"compare\":[";
    for (int i=0;i<6;++i) {
        const auto& a=reports[i];
        if(i) std::cout<<',';
        std::cout<<'['<<a.wait<<','<<a.turnaround<<','<<a.response<<','<<a.utilization;
        for(auto f:a.finish) std::cout<<','<<f;
        std::cout<<']';
    }
    std::cout<<"]}";
}
