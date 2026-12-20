#include <exception>
#include <iostream>
#include <string>
#include <iomanip>
#include "cpu.hpp"
#include "paging.hpp"
#include "memory.hpp"
#include "disk.hpp"

int main(int argc,char** argv) {
    try {
        if(argc!=2) throw std::invalid_argument("Select a laboratory");
        std::string route=argv[1];
        if(route=="cpu") cpu();
        else if(route=="paging") paging();
        else if(route=="memory") memory();
        else if(route=="disk") disk();
        else throw std::invalid_argument("Unknown laboratory");
    } catch(const std::exception& err) {
        std::cout << "{\"error\":" << std::quoted(err.what()) << "}";
    }
}
