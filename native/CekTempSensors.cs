// Reads the temperature of the processor and the memory, and the board's fans, on Windows, which only an elevated program can do.
// It uses LibreHardwareMonitorLib (MPL-2.0) and the signed PawnIO driver. It only reads: it never sets a fan speed.
//
//   enable     asks for permission once, then installs the driver, a copy in Program Files and a task to start it
//   disable    removes that copy and the task
//   read       what the task runs: writes one line of JSON every 2 s to a pipe, and quits when nobody listens
//   once       prints one reading
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Pipes;
using System.Reflection;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;
using LibreHardwareMonitor.Hardware;
using Microsoft.Win32;

[assembly: AssemblyTitle("CekTemp+ sensors")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Program
{
    const string Task = "CekTemp sensors", Pipe = "cektemp-sensors";
    const string DriverHash = "1f519a22e47187f70a1379a48ca604981c4fcf694f4e65b734aaa74a9fba3032";
    static readonly string Here = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "CekTemp Sensors");

    static int Main(string[] args)
    {
        try
        {
            switch (args.Length > 0 ? args[0] : "")
            {
                case "enable": return Elevate("install " + WindowsIdentity.GetCurrent().User.Value);
                case "disable": return Elevate("remove");
                case "install": return Install(new SecurityIdentifier(args[1]));
                case "remove": return Remove();
                case "read": return Read();
                case "once": using (var s = new Sensors()) { s.Read(); Thread.Sleep(1000); Console.WriteLine(s.Read()); } return 0;
                default: return 2;
            }
        }
        catch (System.ComponentModel.Win32Exception e) { return e.NativeErrorCode == 1223 ? 3 : 1; }   // 3: the person said no
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
    }

    static int Run(string file, string arguments, bool elevated)
    {
        var info = new ProcessStartInfo(file, arguments) { UseShellExecute = elevated, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden };
        if (elevated) info.Verb = "runas";
        using (var p = Process.Start(info)) { p.WaitForExit(); return p.ExitCode; }
    }
    static int Elevate(string arguments) { return Run(Assembly.GetExecutingAssembly().Location, arguments, true); }
    static string System32(string name) { return Path.Combine(Environment.SystemDirectory, name); }

    static int Install(SecurityIdentifier user)
    {
        string setup = Path.Combine(Here, "PawnIO_setup.exe");
        if (!DriverInstalled())
        {
            // Held open while it is checked and run, so it cannot be swapped in between.
            using (var file = new FileStream(setup, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var sha = SHA256.Create())
            {
                if (BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "").ToLowerInvariant() != DriverHash) return 4;
                Run(setup, "-install -silent", false);
            }
            for (int i = 0; !DriverInstalled(); i++) { if (i == 20) return 5; Thread.Sleep(500); }
        }
        // The task runs with administrator rights, so what it runs must be where only administrators can write.
        Stop();
        if (Directory.Exists(Home)) Directory.Delete(Home, true);
        Directory.CreateDirectory(Home);
        foreach (string f in Directory.GetFiles(Here))
            if (f != setup) File.Copy(f, Path.Combine(Home, Path.GetFileName(f)));

        string xml = Path.Combine(Home, "task.xml");
        File.WriteAllText(xml, "<?xml version=\"1.0\" encoding=\"UTF-16\"?><Task version=\"1.2\" xmlns=\"http://schemas.microsoft.com/windows/2004/02/mit/task\">"
            + "<RegistrationInfo><Description>Reads the processor temperature and the fans for CekTemp+ while it is open.</Description></RegistrationInfo>"
            + "<Principals><Principal id=\"a\"><UserId>" + user.Value + "</UserId><LogonType>InteractiveToken</LogonType><RunLevel>HighestAvailable</RunLevel></Principal></Principals>"
            + "<Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><AllowStartOnDemand>true</AllowStartOnDemand></Settings>"
            + "<Actions Context=\"a\"><Exec><Command>\"" + System.Security.SecurityElement.Escape(Path.Combine(Home, "CekTempSensors.exe")) + "\"</Command><Arguments>read</Arguments></Exec></Actions></Task>", Encoding.Unicode);
        return Run(System32("schtasks.exe"), "/Create /F /TN \"" + Task + "\" /XML \"" + xml + "\"", false) == 0 ? 0 : 6;
    }
    /// The library looks for the driver once, when it is loaded, so right after installing it would still say no. This looks again.
    static bool DriverInstalled()
    {
        foreach (var view in new[] { RegistryView.Registry64, RegistryView.Registry32 })
            using (var root = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, view))
            using (var key = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO"))
            {
                Version v;
                if (key != null && Version.TryParse(key.GetValue("DisplayVersion") as string, out v)) return true;
            }
        return false;
    }

    static void Stop()
    {
        Run(System32("schtasks.exe"), "/End /TN \"" + Task + "\"", false);
        foreach (var p in Process.GetProcessesByName("CekTempSensors"))
            using (p)
                try { if (string.Equals(Path.GetDirectoryName(p.MainModule.FileName), Home, StringComparison.OrdinalIgnoreCase)) { p.Kill(); p.WaitForExit(5000); } } catch { }
    }
    static int Remove()
    {
        Stop();
        Run(System32("schtasks.exe"), "/Delete /F /TN \"" + Task + "\"", false);
        if (Directory.Exists(Home)) Directory.Delete(Home, true);
        return 0;   // PawnIO stays: other programs may use it, and it has its own entry in the list of apps
    }

    static int Read()
    {
        var who = new PipeSecurity();
        who.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, AccessControlType.Allow));
        who.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.InteractiveSid, null), PipeAccessRights.Read | PipeAccessRights.Synchronize, AccessControlType.Allow));
        who.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid, null), PipeAccessRights.FullControl, AccessControlType.Deny));
        using (var pipe = new NamedPipeServerStream(Pipe, PipeDirection.Out, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 0, 65536, who))
        using (var sensors = new Sensors())
            while (true)
            {
                var wait = pipe.BeginWaitForConnection(null, null);
                if (!wait.AsyncWaitHandle.WaitOne(15000)) return 0;   // the app is closed
                pipe.EndWaitForConnection(wait);
                try { while (true) { byte[] line = Encoding.UTF8.GetBytes(sensors.Read() + "\n"); pipe.Write(line, 0, line.Length); Thread.Sleep(2000); } }
                catch (IOException) { pipe.Disconnect(); }
            }
    }
}

sealed class Sensors : IDisposable
{
    readonly Computer computer = new Computer { IsCpuEnabled = true, IsMotherboardEnabled = true, IsMemoryEnabled = true };
    readonly HashSet<string> turned = new HashSet<string>();   // connectors where a fan has been seen turning
    public Sensors() { computer.Open(); }
    public void Dispose() { computer.Close(); }

    static string Text(string s)
    {
        var b = new StringBuilder("\"");
        foreach (char c in s ?? "") if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c >= ' ') b.Append(c);
        return b.Append('"').ToString();
    }
    static string Number(float v) { return Math.Round(v, 1).ToString(CultureInfo.InvariantCulture); }

    public string Read()
    {
        float cpu = 0; int rank = 0; string name = "", chip = "";
        var fans = new List<string>(); var memory = new List<string>();
        var todo = new Stack<IHardware>(computer.Hardware);
        while (todo.Count > 0)
        {
            IHardware h = todo.Pop(); h.Update();
            foreach (IHardware sub in h.SubHardware) todo.Push(sub);
            if (h.HardwareType == HardwareType.Cpu) name = h.Name;
            if (h.HardwareType == HardwareType.SuperIO) chip = h.Name;
            foreach (ISensor s in h.Sensors)
            {
                if (!s.Value.HasValue || float.IsNaN(s.Value.Value)) continue;
                float v = s.Value.Value;
                if (h.HardwareType == HardwareType.Cpu && s.SensorType == SensorType.Temperature && v > 5 && v < 130)
                {
                    // The figure for the whole chip wins over the ones for its parts.
                    int r = s.Name.Contains("Tctl") || s.Name.Contains("Tdie") || s.Name == "CPU Package" ? 3 : s.Name == "Core Max" ? 2 : s.Name.Contains("Distance") ? 0 : 1;
                    if (r > rank || (r == rank && r > 0 && v > cpu)) { cpu = v; rank = r; }
                }
                // Each module also lists its limits as if they were temperatures.
                if (h.HardwareType == HardwareType.Memory && s.SensorType == SensorType.Temperature && v > 5 && v < 130 && !s.Name.Contains("Limit") && !s.Name.Contains("Resolution"))
                    memory.Add("{\"id\":" + Text(s.Identifier.ToString()) + ",\"name\":" + Text(h.Name) + ",\"temp\":" + Number(v) + "}");
                if (s.SensorType == SensorType.Fan && h.HardwareType != HardwareType.Cpu)
                {
                    string id = s.Identifier.ToString();
                    if (v > 0) turned.Add(id);
                    if (turned.Contains(id)) fans.Add("{\"id\":" + Text(id) + ",\"name\":" + Text(s.Name) + ",\"rpm\":" + Number(v) + "}");
                }
            }
        }
        return "{\"cpu\":" + (rank > 0 ? Number(cpu) : "null") + ",\"name\":" + Text(name) + ",\"chip\":" + Text(chip) + ",\"memory\":[" + string.Join(",", memory) + "],\"fans\":[" + string.Join(",", fans) + "]}";
    }
}
