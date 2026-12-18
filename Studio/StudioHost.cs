using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Collections.Generic;
using System.Windows.Forms;

[assembly:System.Reflection.AssemblyFileVersion("1.7.27.0")]
static class StudioHost {
    const string Title = "ZanZarah Studio 1.7.27";
    static bool Valid(string dir) {
        return !String.IsNullOrEmpty(dir) && File.Exists(Path.Combine(dir,"Data","_fb0x04.fbs"));
    }
    [STAThread] static int Main(string[] args) {
        var start = Process.GetCurrentProcess().StartTime.ToUniversalTime();
        var clock = new Dictionary<string,long>();
        Action<string> mark = key=>clock[key]=(long)(DateTime.UtcNow-start).TotalMilliseconds;
        mark("launcher");
        bool profile = args.Length==1 && args[0]=="--profile-launch";
        bool test = args.Length==1 && args[0]=="--check";
        var parent = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar)).FullName;
        var log = Path.Combine(parent,"launch.log");
        System.Threading.EventWaitHandle reopen=null;
        try {
            string game = args.Length==2 && args[0]=="--game" ? args[1] : Environment.GetEnvironmentVariable("ZAN_GAME");
            if (!Valid(game) && !test) {
                using (var picker = new FolderBrowserDialog {
                    Description="Select the ZanZarah folder containing Data and System", ShowNewFolderButton=false
                }) {
                    if (picker.ShowDialog()!=DialogResult.OK) return 0;
                    game=picker.SelectedPath;
                }
            }
            if (!Valid(game)) throw new DirectoryNotFoundException("Select the ZanZarah folder containing Data and System.");
            mark("folderReady");
            var root = Path.Combine(parent,"runtime");
            mark("filesReady");
            var info = new ProcessStartInfo(Path.Combine(root,"node.exe"),"studio.cjs") {
                WorkingDirectory=Path.Combine(root,"IDE"), UseShellExecute=false, CreateNoWindow=true,
                RedirectStandardOutput=true, RedirectStandardError=true
            };
            info.EnvironmentVariables["ZAN_GAME"]=game;
            info.EnvironmentVariables["ZAN_STUDIO_PORT"]="0";
            info.EnvironmentVariables.Remove("ZAN_STUDIO_LIFETIME");
            if (!profile && !test) {
                var key=Path.GetFullPath(game).TrimEnd('\\','/').ToUpperInvariant();
                byte[] hash;
                using (var sha=System.Security.Cryptography.SHA256.Create())
                    hash=sha.ComputeHash(System.Text.Encoding.UTF8.GetBytes(key));
                bool created;
                reopen=new System.Threading.EventWaitHandle(false,System.Threading.EventResetMode.AutoReset,
                    @"Local\ZanZarahStudio-"+BitConverter.ToString(hash),out created);
                if (!created) { reopen.Set(); Console.WriteLine("ready"); return 0; }
                // A stable origin keeps browser drafts available across portable upgrades.
                info.EnvironmentVariables["ZAN_STUDIO_PORT"]=(21000+BitConverter.ToUInt16(hash,0)%17000).ToString();
                info.EnvironmentVariables["ZAN_STUDIO_LIFETIME"]="tabs";
            }
            info.EnvironmentVariables.Remove("NODE_OPTIONS");
            info.EnvironmentVariables.Remove("NODE_PATH");
            mark("nodeStart");
            using (var child=Process.Start(info))
            using (var tray=new NotifyIcon {Icon=SystemIcons.Application,Text=Title})
            using (var menu=new ContextMenuStrip()) {
                try {
                    var errors=child.StandardError.ReadToEndAsync();
                    var ready=child.StandardOutput.ReadLineAsync();
                    if (!ready.Wait(30000)) throw new TimeoutException("Studio startup timed out.");
                    Uri uri;
                    if (!Uri.TryCreate(ready.Result,UriKind.Absolute,out uri) || uri.Scheme!="http" || uri.Host!="127.0.0.1")
                        throw new Exception(errors.Wait(1000) ? errors.Result : "Studio startup failed.");
                    mark("serverReady");
                    if (test) {
                        using (var client=new WebClient {Proxy=null})
                            if (client.DownloadString(uri).Length==0) throw new Exception("Empty Studio page.");
                        var bytes=System.Text.Encoding.UTF8.GetBytes(root);
                        Console.OpenStandardOutput().Write(bytes,0,bytes.Length);
                        return 0;
                    }
                    EventHandler open=(s,e)=>Process.Start(uri.AbsoluteUri);
                    menu.Items.Add("Open Studio",null,open);
                    menu.Items.Add("Open application files",null,(s,e)=>Process.Start(root));
                    menu.Items.Add("Exit Studio",null,(s,e)=>Application.ExitThread());
                    tray.ContextMenuStrip=menu;
                    tray.DoubleClick+=open;
                    tray.Visible=true;
                    bool saved=false;
                    using (var timer=new Timer {Interval=1000}) {
                        timer.Tick+=(s,e)=>{if(child.HasExited) Application.ExitThread(); else if(reopen!=null && reopen.WaitOne(0)) open(null,EventArgs.Empty);};
                        timer.Start();
                        var report=Path.Combine(parent,"last-launch.json");
                        var serializer=new System.Web.Script.Serialization.JavaScriptSerializer();
                        var metrics=child.StandardOutput.ReadLineAsync();
                        mark("browserOpen");
                        var deadline=DateTime.UtcNow.AddSeconds(45);
                        timer.Tick+=(s,e)=>{
                            if (saved) return;
                            if (metrics.IsCompleted && metrics.Result!=null) {
                                saved=true;
                                var browser=serializer.Deserialize<Dictionary<string,long>>(metrics.Result);
                                try { File.WriteAllText(report,serializer.Serialize(new {
                                    processStartUtc=start.ToString("o"),launcherMs=clock,browserMs=browser,
                                    totalMs=browser["navigationStartUtc"]-(start.Ticks-621355968000000000L)/10000+browser["frame"]
                                })); } catch (IOException) {} catch (UnauthorizedAccessException) {}
                                if (profile) Application.ExitThread();
                            } else if (profile && DateTime.UtcNow>deadline) Application.ExitThread();
                        };
                        open(null,EventArgs.Empty);
                        if (!profile) Console.WriteLine("ready");
                        Application.Run();
                    }
                    if (profile && !saved) return 2;
                    if (child.HasExited && child.ExitCode!=0) throw new Exception(errors.Result);
                } finally {
                    tray.Visible=false;
                    if (!child.HasExited) { child.Kill(); child.WaitForExit(); }
                }
            }
            return 0;
        } catch (Exception e) {
            try { File.WriteAllText(log,e.ToString()); } catch (IOException) {} catch (UnauthorizedAccessException) {}
            if (!test) MessageBox.Show("Could not start Studio.\n"+e.Message+"\n"+log,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        } finally { if(reopen!=null) reopen.Dispose(); }
    }
}
