// NEXUS.exe: starts the game by running start-nexus.bat, which sits in the same folder.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;

[assembly: AssemblyTitle("NEXUS: Beyond the Unknown")]
[assembly: AssemblyProduct("NEXUS")]
[assembly: AssemblyVersion("0.0.0.0")]

static class Launcher
{
    static int Main()
    {
        string folder = AppDomain.CurrentDomain.BaseDirectory, script = Path.Combine(folder, "start-nexus.bat");
        if (!File.Exists(script))
        {
            Console.WriteLine("\n  start-nexus.bat is missing. Extract the whole zip file first, then open NEXUS.exe again.\n\n  Press any key to close.");
            if (!Console.IsInputRedirected) Console.ReadKey(true);
            return 1;
        }
        Console.CancelKeyPress += delegate(object s, ConsoleCancelEventArgs e) { e.Cancel = true; }; // the script handles Ctrl+C
        var start = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/d /c .\\start-nexus.bat") { WorkingDirectory = folder, UseShellExecute = false };
        using (var p = Process.Start(start)) { p.WaitForExit(); return p.ExitCode; }
    }
}
