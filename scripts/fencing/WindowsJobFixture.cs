using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

internal static class WindowsJobFixture
{
    private const int TimeoutMs = 10000;
    private const int SupervisorLifetimeMs = 45000;
    private const int SleepMs = 120000;
    private const int Synchronize = 0x100000;
    private const uint WaitTimeout = 258;
    private static string Exe { get { return Assembly.GetExecutingAssembly().Location; } }

    private static int Main(string[] args)
    {
        try
        {
            if (args.Length == 0) RunController();
            else if (args.Length == 3 && args[0] == "omega") RunOmegaController(args[1], args[2]);
            else if (args.Length == 3 && args[0] == "tirion-marker") RunRestrictedTirion(args[1], args[2], false);
            else if (args.Length == 3 && args[0] == "toggly-s8786") RunRestrictedTirion(args[1], args[2], true);
            else if (args.Length == 3 && args[0] == "toggly-nemotron") RunRestrictedTirion(args[1], args[2], true, true);
            else if (args.Length == 3 && args[0] == "toggly-nemotron-init") RunRestrictedTirion(args[1], args[2], true, true, true);
            else if (args.Length == 3 && args[0] == "toggly-guardian") RunGuardian(args[1], args[2]);
            else if (args[0] == "supervisor") Supervise(int.Parse(args[1], CultureInfo.InvariantCulture));
            else if (args[0] == "root")
            {
                using (Process.Start(StartInfo("leaf"))) Thread.Sleep(SleepMs);
            }
            else if (args[0] == "leaf") Thread.Sleep(SleepMs);
            else throw new ArgumentException("Unknown fixture role");
            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }

    private static ProcessStartInfo StartInfo(string args)
    {
        return new ProcessStartInfo(Exe, args) { UseShellExecute = false, CreateNoWindow = true };
    }

    private static void RunController()
    {
        ProcessStartInfo start = StartInfo("supervisor " + Process.GetCurrentProcess().Id);
        start.RedirectStandardOutput = true;
        using (Process supervisor = Process.Start(start))
        {
            IntPtr root = IntPtr.Zero, leaf = IntPtr.Zero;
            try
            {
                var receipt = supervisor.StandardOutput.ReadLineAsync();
                if (!receipt.Wait(TimeoutMs)) throw new TimeoutException("Timed out waiting for supervisor readiness");
                if (receipt.Result == null) throw new InvalidOperationException("Supervisor exited before readiness; see its stderr");
                string[] fields = receipt.Result.Split(' ');
                if (fields.Length != 3 || fields[0] != "ready") throw new InvalidOperationException("Invalid supervisor receipt");
                root = new IntPtr(long.Parse(fields[1], CultureInfo.InvariantCulture));
                leaf = new IntPtr(long.Parse(fields[2], CultureInfo.InvariantCulture));
                ExpectWait(root, 0, WaitTimeout, "root must be alive before supervisor kill");
                ExpectWait(leaf, 0, WaitTimeout, "leaf must be alive before supervisor kill");

                // Kill exactly the supervisor, not its process tree or either member.
                // No job handle was duplicated into this process.
                supervisor.Kill();
                if (!supervisor.WaitForExit(TimeoutMs)) throw new TimeoutException("Supervisor did not exit");
                ExpectWait(root, TimeoutMs, 0, "root must exit after supervisor kill");
                ExpectWait(leaf, TimeoutMs, 0, "leaf must exit after supervisor kill");
                Console.WriteLine("PASS: supervisor killed; both previously live job members exited (retained handles)");
            }
            finally
            {
                Close(root);
                Close(leaf);
                if (!supervisor.HasExited)
                {
                    try { supervisor.Kill(); }
                    catch (InvalidOperationException) { if (!supervisor.HasExited) throw; }
                    if (!supervisor.WaitForExit(TimeoutMs)) throw new TimeoutException("Supervisor cleanup timed out");
                }
            }
        }
    }

    private static void CheckNodePath(string node)
    {
        if (!Path.IsPathRooted(node) || !string.Equals(Path.GetFileName(node), "node.exe", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Expected the installed node.exe");
    }

    private static void RunGuardian(string node, string fixtureDirectory)
    {
        CheckNodePath(node);
        string script = Path.GetFullPath(Path.Combine(fixtureDirectory, "toggly-s8786-repair.ts"));
        using (var hash = SHA256.Create())
            if (BitConverter.ToString(hash.ComputeHash(File.ReadAllBytes(script))).Replace("-", "") != RepairDigest)
                throw new InvalidOperationException("Audited Guardian source hash mismatch");
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        Check(job != IntPtr.Zero, "CreateJobObject(Guardian)");
        ProcessInformation root = new ProcessInformation();
        try
        {
            ConfigureJob(job);
            root = CreateSuspendedMember(job, node, Quote(node) + " " + Quote(script) + " nemotron-verify");
            bool member;
            Check(IsProcessInJob(root.Process, job, out member) && member, "Guardian membership before resume");
            Check(ResumeThread(root.Thread) != uint.MaxValue, "ResumeThread(Guardian)");
            ExpectWait(root.Process, 150000, 0, "Guardian verification");
            uint code;
            Check(GetExitCodeProcess(root.Process, out code), "GetExitCodeProcess(Guardian)");
            if (code != 0) throw new InvalidOperationException("Guardian verification exited " + code);
            Check(CloseHandle(job), "CloseHandle(Guardian job)");
            job = IntPtr.Zero;
            Console.WriteLine("PASS: independently fenced Guardian exited successfully");
        }
        finally
        {
            Close(job);
            Close(root.Thread);
            Close(root.Process);
        }
    }

    private const string RepairDigest = "7C828729BE8D9FB9B0E4B1E3AEC8718684B326C04A874201E95EDD72DD72250E";
    private static void RunRestrictedTirion(string node, string fixtureDirectory, bool repair, bool nemotron = false, bool initialize = false)
    {
        CheckNodePath(node);
        string script = Path.GetFullPath(repair ? Path.Combine(fixtureDirectory, "toggly-s8786-repair.ts") :
            Path.Combine(fixtureDirectory, "..", "..", "src", "integrations", "tirion", "marker.ts"));
        string operation = repair ? "fixed local Toggly S8786 repair" : "fixed marker";
        // Both audited sources require the inner sandbox, workspace-only access,
        // fail-on-ask, and no subagents. Marker admits write_file; repair admits
        // read_slice and apply_patch. Source changes fail closed.
        const string markerDigest = "434FF87EFB87D95F81A370F5E699B937141B82212778C988A6B03E3408C7D333";
        const string repairDigest = RepairDigest;
        using (var hash = SHA256.Create())
        {
            string digest = BitConverter.ToString(hash.ComputeHash(File.ReadAllBytes(script))).Replace("-", "");
            if (!string.Equals(digest, repair ? repairDigest : markerDigest, StringComparison.Ordinal))
                throw new InvalidOperationException("Audited source hash mismatch; refusing to launch " + operation);
        }
        string tirion = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "tirion", nemotron ? @".tirion.exe.releases\0feec39c214d3a3cb881ee71308b964eaa65f49fd54fa68f1a130890e240426c\tirion.exe" : "tirion.exe");
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        Check(job != IntPtr.Zero, "CreateJobObject(marker)");
        IntPtr worker = IntPtr.Zero;
        ProcessInformation root = new ProcessInformation();
        try
        {
            ConfigureJob(job);
            root = CreateSuspendedMember(job, node, Quote(node) + " " + Quote(script) + (initialize ? " nemotron-init" : nemotron ? " nemotron-repair" : repair ? " repair" : ""));
            Check(ResumeThread(root.Thread) != uint.MaxValue, "ResumeThread(marker supervisor)");
            Stopwatch timer = Stopwatch.StartNew();
            for (;;)
            {
                if (worker == IntPtr.Zero) worker = FindImageInJob(job, root.ProcessId, tirion);
                uint state = WaitForSingleObject(root.Process, 20);
                Check(state != uint.MaxValue, "WaitForSingleObject(marker supervisor)");
                if (state == 0) break;
                if (timer.ElapsedMilliseconds >= 110000) throw new TimeoutException("Fixed marker exceeded the outer Job Object deadline");
            }
            uint code;
            Check(GetExitCodeProcess(root.Process, out code), "GetExitCodeProcess(marker supervisor)");
            Check(CloseHandle(job), "CloseHandle(marker job)");
            job = IntPtr.Zero;
            if (worker != IntPtr.Zero) ExpectWait(worker, TimeoutMs, 0, "Tirion worker must exit by marker job close");
            if (code != 0) throw new InvalidOperationException(operation + " supervisor exited " + code + "; verified Tirion job member: " + (worker != IntPtr.Zero));
            if (worker == IntPtr.Zero) throw new InvalidOperationException(operation + " exited successfully but Tirion job membership was not observed");
            if (initialize) {
                string proof = Path.GetFullPath(Path.Combine(fixtureDirectory, "..", "..", ".nightwatch", "toggly-nemotron", "fenced-init.ok"));
                using (var writer = new StreamWriter(new FileStream(proof, FileMode.CreateNew, FileAccess.Write))) writer.Write(repairDigest);
            }
            Console.WriteLine("PASS: restricted Omega–Tirion " + operation + "; pinned Tirion image was in the job and both process handles are signaled");
        }
        finally
        {
            Close(job);
            if (job != IntPtr.Zero && root.Process != IntPtr.Zero) WaitForSingleObject(root.Process, TimeoutMs);
            if (job != IntPtr.Zero && worker != IntPtr.Zero) WaitForSingleObject(worker, TimeoutMs);
            Close(worker);
            Close(root.Thread);
            Close(root.Process);
        }
    }

    private static IntPtr FindImageInJob(IntPtr job, int rootId, string expectedImage)
    {
        int size = 8 + 64 * IntPtr.Size;
        IntPtr data = Marshal.AllocHGlobal(size);
        try
        {
            Check(QueryInformationJobObject(job, 3, data, size, IntPtr.Zero), "QueryInformationJobObject(marker ProcessIdList)");
            int count = Marshal.ReadInt32(data, 4);
            for (int i = 0; i < count; i++)
            {
                int id = Marshal.ReadIntPtr(data, 8 + i * IntPtr.Size).ToInt32();
                if (id == rootId) continue;
                IntPtr process = OpenProcess(Synchronize | 0x1000, false, id);
                if (process == IntPtr.Zero) continue; // Transient git/host helpers can exit between the list and open.
                bool retain = false;
                try
                {
                    var image = new StringBuilder(32768);
                    int length = image.Capacity;
                    bool member;
                    if (!QueryFullProcessImageName(process, 0, image, ref length) ||
                        !string.Equals(image.ToString(), expectedImage, StringComparison.OrdinalIgnoreCase)) continue;
                    Check(IsProcessInJob(process, job, out member), "IsProcessInJob(pinned Tirion)");
                    if (!member) continue;
                    ExpectWait(process, 0, WaitTimeout, "pinned Tirion must be alive when membership is captured");
                    retain = true;
                    return process;
                }
                finally { if (!retain) Close(process); }
            }
            return IntPtr.Zero;
        }
        finally { Marshal.FreeHGlobal(data); }
    }

    private static void RunOmegaController(string node, string fixtureDirectory)
    {
        CheckNodePath(node);
        string fixture = Path.GetFullPath(Path.Combine(fixtureDirectory, "omega-job-supervisor.ts"));
        string temp = Path.GetDirectoryName(Exe);
        RunOmegaTrial(node, fixture, Path.Combine(temp, "kill-supervisor"), true);
        RunOmegaTrial(node, fixture, Path.Combine(temp, "close-job"), false);
    }

    private static void RunOmegaTrial(string node, string fixture, string dir, bool killSupervisor)
    {
        Directory.CreateDirectory(dir);
        string ready = Path.Combine(dir, "omega-ready"), failure = Path.Combine(dir, "omega-failure");
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        Check(job != IntPtr.Zero, "CreateJobObject");
        var members = new Dictionary<int, IntPtr>();
        ProcessInformation root = new ProcessInformation();
        try
        {
            ConfigureJob(job);
            root = CreateSuspendedMember(job, node, Quote(node) + " " + Quote(fixture) + " " + Quote(dir));
            Check(ResumeThread(root.Thread) != uint.MaxValue, "ResumeThread(Omega supervisor)");
            Stopwatch timer = Stopwatch.StartNew();
            while (!File.Exists(ready))
            {
                if (timer.ElapsedMilliseconds >= TimeoutMs || WaitForSingleObject(root.Process, 20) != WaitTimeout)
                    throw new InvalidOperationException(File.Exists(failure) ? File.ReadAllText(failure) : "Omega supervisor did not report readiness");
            }
            int leafId = int.Parse(File.ReadAllText(ready), CultureInfo.InvariantCulture);
            CaptureOmegaMembers(job, root.ProcessId, members);
            IntPtr leaf;
            if (!members.TryGetValue(leafId, out leaf)) throw new InvalidOperationException("Reported Omega leaf is not a job member");
            ExpectWait(root.Process, 0, WaitTimeout, "Omega supervisor must be alive before kill");
            ExpectWait(leaf, 0, WaitTimeout, "Omega leaf must be alive before kill");
            if (killSupervisor)
            {
                Check(TerminateProcess(root.Process, 99), "TerminateProcess(Omega supervisor only)");
                ExpectWait(root.Process, TimeoutMs, 0, "Omega supervisor must exit after kill");
                uint result = WaitForSingleObject(leaf, 1000);
                Check(result != uint.MaxValue, "WaitForSingleObject(Omega leaf with job held open)");
                if (result == 0)
                {
                    uint exitCode;
                    Check(GetExitCodeProcess(leaf, out exitCode), "GetExitCodeProcess(Omega leaf)");
                    Console.WriteLine("OBSERVED: leaf exited after supervisor-only kill while controller still held job open (exit code " + exitCode + ")");
                }
                else if (result == WaitTimeout)
                    Console.WriteLine("OBSERVED: leaf still alive one second after supervisor-only kill, with controller job held open");
                else throw new InvalidOperationException("Unexpected Omega leaf wait result: " + result);
            }
            Check(CloseHandle(job), "CloseHandle(controller-owned job)");
            job = IntPtr.Zero;
            timer.Restart();
            ExpectWait(root.Process, TimeoutMs, 0, "Omega supervisor must exit by the end of the trial");
            foreach (IntPtr member in members.Values)
                ExpectWait(member, Math.Max(0, TimeoutMs - (int)timer.ElapsedMilliseconds), 0, "Omega job member must exit after controller closes the job");
            Console.WriteLine("PASS: " + (killSupervisor ? "supervisor-only kill, then job close" : "job close only") + "; Node Omega supervisor, leaf, and " + (members.Count - 1) + " additional job members exited (retained handles)");
        }
        finally
        {
            Close(job);
            if (job != IntPtr.Zero && root.Process != IntPtr.Zero) WaitForSingleObject(root.Process, TimeoutMs);
            Close(root.Thread);
            Close(root.Process);
            foreach (IntPtr member in members.Values) Close(member);
        }
    }

    private static void CaptureOmegaMembers(IntPtr job, int rootId, Dictionary<int, IntPtr> members)
    {
        // Omega can launch a helper as well as the leaf. Retain handles for the
        // entire bounded snapshot and separately identify the leaf by its stdout PID.
        int size = 8 + 16 * IntPtr.Size;
        IntPtr data = Marshal.AllocHGlobal(size);
        try
        {
            Check(QueryInformationJobObject(job, 3, data, size, IntPtr.Zero), "QueryInformationJobObject(Omega ProcessIdList)");
            int count = Marshal.ReadInt32(data, 4);
            for (int i = 0; i < count; i++)
            {
                int id = Marshal.ReadIntPtr(data, 8 + i * IntPtr.Size).ToInt32();
                if (id != rootId) members.Add(id, OpenVerifiedMember(job, id));
            }
        }
        finally { Marshal.FreeHGlobal(data); }
    }

    private static string Quote(string path) { return "\"" + path + "\""; }

    private static void ConfigureJob(IntPtr job)
    {
        JobLimits limits = new JobLimits();
        limits.Basic.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE only; no breakaway.
        Check(SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(typeof(JobLimits))), "SetInformationJobObject(KILL_ON_JOB_CLOSE)");
    }

    private static void Supervise(int controllerId)
    {
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        Check(job != IntPtr.Zero, "CreateJobObject");
        IntPtr controller = IntPtr.Zero, leaf = IntPtr.Zero;
        ProcessInformation root = new ProcessInformation();
        try
        {
            ConfigureJob(job);
            root = CreateSuspendedMember(job, Exe, Quote(Exe) + " root");
            Check(ResumeThread(root.Thread) != uint.MaxValue, "ResumeThread(root)");
            leaf = OpenLeaf(job, root.ProcessId);
            controller = OpenProcess(0x40, false, controllerId); // PROCESS_DUP_HANDLE
            Check(controller != IntPtr.Zero, "OpenProcess(controller)");
            IntPtr rootCopy = DuplicateTo(root.Process, controller);
            IntPtr leafCopy = DuplicateTo(leaf, controller);
            Console.WriteLine("ready " + rootCopy.ToInt64() + " " + leafCopy.ToInt64());
            Console.Out.Flush();
            // Failure-path watchdog if the controller vanishes. Longer than readiness + kill wait.
            Thread.Sleep(SupervisorLifetimeMs);
            throw new TimeoutException("Supervisor watchdog elapsed without being killed");
        }
        finally
        {
            Close(job);
            Close(root.Thread);
            Close(root.Process);
            Close(leaf);
            Close(controller);
        }
    }

    private static ProcessInformation CreateSuspendedMember(IntPtr job, string executable, string command)
    {
        IntPtr bytes = IntPtr.Zero;
        bool sized = InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref bytes);
        int sizeError = Marshal.GetLastWin32Error();
        if (sized || sizeError != 122 || bytes == IntPtr.Zero)
            throw new Win32Exception(sizeError, "InitializeProcThreadAttributeList(size) failed (Win32 " + sizeError + ")");
        IntPtr list = Marshal.AllocHGlobal(bytes), value = IntPtr.Zero;
        bool initialized = false;
        try
        {
            Check(InitializeProcThreadAttributeList(list, 1, 0, ref bytes), "InitializeProcThreadAttributeList");
            initialized = true;
            value = Marshal.AllocHGlobal(IntPtr.Size);
            Marshal.WriteIntPtr(value, job);
            // PROC_THREAD_ATTRIBUTE_JOB_LIST: attach atomically, even if supervisor dies during launch.
            Check(UpdateProcThreadAttribute(list, 0, new IntPtr(0x2000D), value, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero), "UpdateProcThreadAttribute(JOB_LIST)");
            StartupInfoEx start = new StartupInfoEx();
            start.Info.Size = Marshal.SizeOf(typeof(StartupInfoEx));
            start.Attributes = list;
            ProcessInformation process;
            // EXTENDED_STARTUPINFO_PRESENT | CREATE_NO_WINDOW | CREATE_SUSPENDED; no breakaway flag.
            Check(CreateProcess(executable, new StringBuilder(command), IntPtr.Zero, IntPtr.Zero, false,
                0x08080004, IntPtr.Zero, null, ref start, out process), "CreateProcess(suspended, JOB_LIST)");
            return process;
        }
        finally
        {
            if (initialized) DeleteProcThreadAttributeList(list);
            Marshal.FreeHGlobal(list);
            Marshal.FreeHGlobal(value);
        }
    }

    private static IntPtr OpenLeaf(IntPtr job, int rootId)
    {
        int size = 8 + 2 * IntPtr.Size;
        IntPtr data = Marshal.AllocHGlobal(size);
        try
        {
            Stopwatch timer = Stopwatch.StartNew();
            while (timer.ElapsedMilliseconds < TimeoutMs / 2)
            {
                // JOBOBJECT_BASIC_PROCESS_ID_LIST: two DWORD counts followed by ULONG_PTR IDs.
                Check(QueryInformationJobObject(job, 3, data, size, IntPtr.Zero), "QueryInformationJobObject(ProcessIdList)");
                if (Marshal.ReadInt32(data, 4) == 2)
                {
                    int first = Marshal.ReadIntPtr(data, 8).ToInt32();
                    int second = Marshal.ReadIntPtr(data, 8 + IntPtr.Size).ToInt32();
                    if (first != rootId && second != rootId) throw new InvalidOperationException("Root missing from job");
                    return OpenVerifiedMember(job, first == rootId ? second : first);
                }
                Thread.Sleep(20);
            }
            throw new TimeoutException("Job did not report both root and leaf");
        }
        finally { Marshal.FreeHGlobal(data); }
    }

    private static IntPtr OpenVerifiedMember(IntPtr job, int id)
    {
        IntPtr process = OpenProcess(Synchronize | 0x1000, false, id);
        Check(process != IntPtr.Zero, "OpenProcess(job member)");
        try
        {
            bool member;
            Check(IsProcessInJob(process, job, out member), "IsProcessInJob(member)");
            if (!member) throw new InvalidOperationException("Process handle does not identify a job member");
            return process;
        }
        catch { Close(process); throw; }
    }

    private static IntPtr DuplicateTo(IntPtr source, IntPtr controller)
    {
        IntPtr copy;
        Check(DuplicateHandle(new IntPtr(-1), source, controller, out copy, Synchronize, false, 0), "DuplicateHandle(member)");
        return copy;
    }

    private static void ExpectWait(IntPtr handle, int milliseconds, uint expected, string step)
    {
        uint actual = WaitForSingleObject(handle, milliseconds);
        Check(actual != uint.MaxValue, "WaitForSingleObject: " + step);
        if (actual != expected) throw new InvalidOperationException(step + " (wait result " + actual + ")");
    }

    private static void Check(bool ok, string operation)
    {
        if (!ok)
        {
            int error = Marshal.GetLastWin32Error();
            throw new Win32Exception(error, operation + " failed (Win32 " + error + "): " + new Win32Exception(error).Message);
        }
    }

    private static void Close(IntPtr handle) { if (handle != IntPtr.Zero) CloseHandle(handle); }

    [StructLayout(LayoutKind.Sequential)]
    private struct BasicLimits
    {
        public long PerProcessTime, PerJobTime;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSet, MaximumWorkingSet;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct JobLimits
    {
        public BasicLimits Basic;
        public ulong ReadOperations, WriteOperations, OtherOperations, ReadBytes, WriteBytes, OtherBytes;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemory, PeakJobMemory;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct StartupInfo
    {
        public int Size;
        public IntPtr Reserved, Desktop, Title;
        public uint X, Y, XSize, YSize, XCountChars, YCountChars, FillAttribute, Flags;
        public ushort ShowWindow, ReservedSize;
        public IntPtr ReservedBytes, StandardInput, StandardOutput, StandardError;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct StartupInfoEx { public StartupInfo Info; public IntPtr Attributes; }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessInformation { public IntPtr Process, Thread; public int ProcessId, ThreadId; }

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetInformationJobObject(IntPtr job, int kind, ref JobLimits limits, int size);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returned);
    [DllImport("kernel32.dll")]
    private static extern void DeleteProcThreadAttributeList(IntPtr list);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool CreateProcess(string application, StringBuilder command, IntPtr processAttributes, IntPtr threadAttributes,
        bool inheritHandles, uint flags, IntPtr environment, string directory, ref StartupInfoEx startup, out ProcessInformation process);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint ResumeThread(IntPtr thread);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool TerminateProcess(IntPtr process, uint exitCode);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetExitCodeProcess(IntPtr process, out uint exitCode);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool QueryFullProcessImageName(IntPtr process, int flags, StringBuilder name, ref int size);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool QueryInformationJobObject(IntPtr job, int kind, IntPtr data, int size, IntPtr returned);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool result);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr OpenProcess(int access, bool inherit, int processId);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool DuplicateHandle(IntPtr sourceProcess, IntPtr source, IntPtr targetProcess, out IntPtr target, int access, bool inherit, uint options);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint WaitForSingleObject(IntPtr handle, int milliseconds);
    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);
}
