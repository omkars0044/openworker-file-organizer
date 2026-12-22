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

**Organize changes files immediately.** Use a backed-up data folder. Avoid repositories, application folders, active downloads and synced folders. Ordinary folders, including hidden ones, lose their structure. Stop cancels pending work. Completed operations remain in place. Wait for changes to settle and inspect the folder before retrying after a failure.

## Sorting preferences

The first time the app finds a choice to make, it asks one or two multiple-choice questions before moving files. For example, you can send receipts to Finance or group them by file type. You can also choose how to handle screenshots, CSV files, mixed formats and unfamiliar extensions. **Save and organize** remembers the answers across folders and restarts. **Cancel run** leaves files and preferences unchanged.

New situations use defaults without another prompt. Receipts go to Finance, screenshots to Images, CSV files to Spreadsheets, and unfamiliar formats to Other. Standard files are grouped by type. Each confidential move still requires separate approval.

A separate OpenWorker agent uses shared local memory for sorting choices. Its persistent state includes memory tool history but receives no filenames, file contents or confidential move decisions. On Windows the store lives under `%LOCALAPPDATA%\OpenWorkerFileOrganizer\preferences`. To reset choices, stop the server and rename that folder. Set `ORGANIZER_MEMORY_DIR` to use a different local profile. Run one server at a time per profile.

## How it works

OpenWorker Harness SDK 0.1.0-beta.6 starts the native runtime. An in-process rules engine serves as its local Chat Completions provider. It schedules bounded batches of tool calls through OpenWorker without an LLM or an API key. The browser shows each callback and its result. A single run is allowed at a time.

1. Scan the tree and reject links and unsupported entries. Leave the existing top-level `Confidential/` tree untouched.
2. Block `read_file` for any basename equal to `.env` or ending in `.key`, ignoring case. Treat these files as confidential without opening them.
3. Scan other files locally in overlapping chunks for common key formats, private key headers, bearer credentials and API key assignments. The tool returns a category or a confidential flag and `[REDACTED]`. File contents never enter the harness, even for unrecognized secrets.
4. Review each proposed move into `Confidential/`. Approval is valid once for that exact source and destination. Skip or press Escape to leave a file in place. Skipped files retain their parent directories. Cancel before the last decision to abandon the run before moves begin.
5. Move approved files directly to `Confidential/`, avoiding temporary exposure in the root. Flatten ordinary files, remove empty directories, sort by type and verify destinations. Duplicate names receive numbered suffixes.

## Privacy and limitations

Patterns can miss unfamiliar, compressed, obfuscated or encrypted secrets and can flag harmless examples. The original files are never redacted on disk. The Confidential folder provides organization only. It does not encrypt files or change access permissions. Filenames are visible in activity and may themselves contain private information.

The five tools operate only on planned relative paths in the selected workspace. Moves use exclusive hard links followed by unlink, so use a local hard-link-capable volume such as NTFS. A locked file, concurrent modification or permission error can interrupt a run. A crash between link and unlink may leave two names for one file. Do not let other processes modify the tree while running. Path checks are application-level, not OS isolation.

Temporary harness history may contain paths and classification results. Normal shutdown removes it. No file data is sent to a cloud service.

Run `npm test` for a disposable directory integration test.
