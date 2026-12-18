using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

[assembly:System.Reflection.AssemblyFileVersion("1.7.27.0")]
static class PortableLauncher {
    // Vortex tracks this executable until it exits. Keep the editor's lifetime
    // independent of launch, but report startup errors to the caller.
    [STAThread] static int Main(string[] args) {
        bool check=args.Length==1 && args[0]=="--check";
        bool profile=args.Length==1 && args[0]=="--profile-launch";
        try {
            string root=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"runtime");
            var info=new ProcessStartInfo(Path.Combine(root,"StudioHost.exe"),check||profile ? args[0] : "") {
                WorkingDirectory=root, UseShellExecute=false, RedirectStandardOutput=true
            };
            if (args.Length==2 && args[0]=="--game")
                info.EnvironmentVariables["ZAN_GAME"]=Path.GetFullPath(args[1]);
            using (var host=Process.Start(info)) {
                if (!check && !profile && host.StandardOutput.ReadLine()=="ready") return 0;
                if (check) host.StandardOutput.BaseStream.CopyTo(Console.OpenStandardOutput());
                host.WaitForExit();
                return host.ExitCode;
            }
        } catch (Exception e) {
            if (!check) MessageBox.Show(e.Message,"ZanZarah Studio",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}

