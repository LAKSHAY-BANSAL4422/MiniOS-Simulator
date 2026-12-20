# Mini Operating System Simulator

An offline, interactive laboratory for Operating Systems Lab (24B11CS312), JIIT Noida. The dashboard follows the supplied monochrome reference. Each card opens a working experiment with editable inputs. The information button shows the project team and course details.

## Run locally

Use Node.js 24.3 or later and a C++17 compiler. Windows builds automatically detect Visual Studio Build Tools with the Desktop development with C++ workload. Linux and macOS builds use g++ by default. Set CXX to a compatible GCC or Clang compiler executable to override detection.

From the project folder run:

```sh
npm run dev
```

Open the localhost address printed by the server (default http://127.0.0.1:4317). Keep the terminal running during the demonstration. On Windows PowerShell, use `npm.cmd` if local execution policy blocks npm.ps1. The project has no third-party runtime or build packages. After the first build, `npm start` starts the existing build. Set the PORT environment variable to select another port.

## Laboratories

| Dashboard module | Experiments |
| --- | --- |
| Process & Thread | Create, admit, dispatch, block, wake and terminate processes. Step through PCBs, thread contexts, program counters, CPU execution and context-switch events. Open the IPC laboratory tab for byte-stream pipes, shared-memory interleavings and addressed message queues. |
| CPU Scheduling | Compare FCFS, SJF, SRTF, Round Robin, Priority and Multilevel Queue scheduling using the same workload. Inspect the Gantt chart and completion, waiting, turnaround and response times. |
| Synchronization | Run mutex and semaphore experiments, a bounded producer–consumer buffer, readers–writers with FIFO admission, dining philosophers and a sleeping barber with limited waiting chairs. |
| Deadlock Analyzer | Edit allocation, maximum claim, outstanding requests and available instances. Inspect resource edges, trace the safety algorithm, detect deadlocks and test requests before granting them. |
| Memory Management | Allocate processes with First, Best or Worst Fit. Inspect the address map, compare fragmentation and observe how compaction changes available space. |
| Virtual Memory | Replay references with FIFO, LRU, Optimal or Clock replacement. Inspect frame contents and compare hits and faults. |
| Mini File System | Navigate a simulated FAT disk. Read and write files, inspect block chains, and exercise full-disk behavior. Open Block I/O Analyzer to compare FCFS, SSTF, SCAN, C-SCAN, LOOK and C-LOOK. |

## Suggested demonstration

1. Open Process & Thread and step through the default sequence. Inspect the new PCB, advance to dispatch, and watch the program counter change on a CPU tick.
2. In IPC, select Shared memory. Step through both reads before either increment and compare the final value with two sequential increments.
3. In Deadlock Analyzer, load Circular wait. Inspect the outstanding requests and the allocation edges. Switch to the textbook example to examine a safe completion sequence.
4. In Mini File System, enter `cat /lab/notes.txt`. Select the file in the tree to see its data blocks. Write a new file using `write /work/demo.txt "OS lab"`, then inspect its chain.
5. Open Block I/O Analyzer and compare a boundary-seeking policy with its LOOK counterpart on the same request queue.

## Architecture

- `public/` holds the HTML shell, responsive styles and favicon. The dashboard, module navigation and local artwork use browser-native components.
- `src/` holds the TypeScript interface. Hash routes support direct module links and browser history. Modules load on demand. Playback advances through calculated snapshots and events.
- `engine/` holds three C++17 programs. The numeric engine handles scheduling, allocation and paging. The concurrency engine handles processes, IPC and synchronization. The resource engine handles Banker’s algorithm, detection and virtual storage.
- `scripts/server.mjs` serves compiled browser assets and dispatches POST requests on a loopback interface. Each route maps to a fixed engine executable. Input is sent to its standard input. JSON results and validation errors return through the shared TypeScript API client.
- `scripts/build.mjs` compiles the native engines into `build/` and strips erasable TypeScript syntax into `dist/`. The browser does not require Node.js or access to native executables. The local service must be running for simulations.
- `tests/` contains deterministic engine checks and request-handler integration tests. Generated build output is ignored by Git.

The project uses a local Node service to run native C++17 directly with the installed compiler. This keeps all simulation calculations and virtual disk commands on the local machine. C++ owns execution results. TypeScript manages experiment configuration, visualizations and playback.

## Modeling decisions

Each experiment has its own state. Process lifecycle steps use explicit dispatch and zero switch overhead. The shared-memory example models a lost update by splitting the read and write into separate operations. Synchronization samples use repeatable instruction sequences so students can replay a problematic interleaving.

Banker’s safety analysis uses maximum claims. Deadlock detection uses current outstanding requests, available instances and actual allocations. The two results answer different questions. A process waiting without holding resources is distinguished from processes in a deadlocked set.

The FAT disk stores file content in simulated fixed-size blocks and directory metadata separately. Empty files occupy zero data blocks. File sizes count UTF-8 bytes. The disk survives navigation between modules in the same page session. Reloading the browser restores the example disk. The terminal interprets commands inside this disk.

## Build and verify

```sh
npm run build
npm test
npm start
```

To rebuild only browser files after an interface edit, run `node scripts/build.mjs web` and reload the browser. For a single native engine, use `node scripts/build.mjs numeric`, `node scripts/build.mjs concurrency` or `node scripts/build.mjs resources`. The test command first rebuilds every engine and all browser assets.
