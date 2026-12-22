# OpenWorker File Organizer

A local web app that sorts a messy directory and shows every filesystem operation in the browser. Built with Node.js, the OpenWorker Harness SDK and vanilla JavaScript.

![File Organizer with the directory field and tool activity panel](organizer.png)

## Example

Suppose two different folders contain a file named `notes.txt`. The organizer preserves both files and verifies their destinations before reporting success.

```text
Before                         After
Downloads/                     Downloads/
├── notes.txt                  ├── Documents/
├── old/                       │   ├── notes.txt
│   └── notes.txt              │   └── notes (2).txt
├── holiday.jpg                ├── Images/
└── unknown.xyz                │   └── holiday.jpg
                               └── Other/
                                   └── unknown.xyz
```

## Quick start

Tested on Windows with Node.js 24 and NTFS. Start with a copy of a sample folder.

```sh
npm ci --include=optional
npm test
npm start
```

Alternatively, double-click Start.cmd on Windows. Leave the console open while using the browser. Press Ctrl+C there to shut down. Node.js 24 and npm are required. The launcher installs locked dependencies on first use if absent. Open the printed local URL if the browser does not start automatically.

Enter a full local folder path or a path relative to your home folder. Downloads/ means the Downloads folder under your home directory. Use the absolute path for redirected Downloads folders.

**Organize changes files immediately.** Use a backed-up data folder. Avoid repositories, application folders, active downloads and synced folders. All nested folders, including hidden ones, lose their structure. Stop cancels pending work. Completed operations remain in place. Wait for changes to settle and inspect the folder before retrying after a failure.

## How it works

OpenWorker Harness SDK 0.1.0-beta.6 starts the native runtime. An in-process rules engine serves as its local Chat Completions provider. It schedules bounded batches of tool calls through OpenWorker without an LLM or an API key. The browser shows each callback and its result. A single run is allowed at a time.

1. Scan the tree and reject links and unsupported entries. Move nested files into the root, adding numbered suffixes to avoid collisions.
2. Remove empty directories from the deepest level upward.
3. Classify by extension and filename. For unknown types, read up to 16 bytes to identify common signatures. Unrecognized files go into Other. Edit groups and classify in agent.mjs to change these rules.
4. Create categories, move files, and verify the root and each destination.

The five tools operate only on planned relative paths in the selected workspace. They require no further approvals. Moves use exclusive hard links followed by unlink, so use a local hard-link-capable volume such as NTFS. A locked file, concurrent modification or permission error can interrupt a run. A crash between link and unlink may leave two names for one file. Do not let other processes modify the tree while running. Path checks are application-level, not OS isolation.

Temporary harness history may contain paths and short file signatures. Normal shutdown removes it. No file data is sent to a cloud service.

Run `npm test` for a disposable directory integration test.
