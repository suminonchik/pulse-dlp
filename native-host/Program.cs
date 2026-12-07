using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Pulse DLP")]
[assembly: AssemblyProduct("Pulse DLP")]
[assembly: AssemblyDescription("Expressive desktop GUI for yt-dlp (Native WebView2 Host)")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

namespace PulseDlp
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool SetDllDirectory(string lpPathName);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr LoadLibrary(string lpFileName);

        public static string RuntimeDir { get; private set; }
        public static string UserDataDir { get; private set; }
        public static string SelfTestScreenshotPath { get; private set; }

        [STAThread]
        private static void Main(string[] args)
        {
            try { SetProcessDPIAware(); } catch { }

            if (args != null && args.Length >= 2 && string.Equals(args[0], "--self-test", StringComparison.OrdinalIgnoreCase))
            {
                SelfTestScreenshotPath = args[1];
            }

            try
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12 | (SecurityProtocolType)3072 | (SecurityProtocolType)12288;
            }
            catch
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            }

            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string appBaseData = Path.Combine(localAppData, "Pulse-DLP");
            RuntimeDir = Path.Combine(appBaseData, "runtime");
            UserDataDir = Path.Combine(appBaseData, "WebView2Data");

            Directory.CreateDirectory(RuntimeDir);
            Directory.CreateDirectory(UserDataDir);

            ExtractNativeLoader(RuntimeDir);

            AppDomain.CurrentDomain.AssemblyResolve += OnResolveAssembly;

            RunApplication();
        }

        private static void ExtractNativeLoader(string targetDir)
        {
            try
            {
                string loaderPath = Path.Combine(targetDir, "WebView2Loader.dll");
                using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("dll/WebView2Loader.dll"))
                {
                    if (s != null)
                    {
                        bool shouldWrite = !File.Exists(loaderPath);
                        if (!shouldWrite)
                        {
                            FileInfo fi = new FileInfo(loaderPath);
                            if (fi.Length != s.Length) shouldWrite = true;
                        }
                        if (shouldWrite)
                        {
                            try
                            {
                                using (FileStream fs = new FileStream(loaderPath, FileMode.Create, FileAccess.Write, FileShare.Read))
                                {
                                    s.CopyTo(fs);
                                }
                            }
                            catch
                            {
                                // May already be loaded by another instance
                            }
                        }
                    }
                }
                SetDllDirectory(targetDir);
                if (File.Exists(loaderPath))
                {
                    LoadLibrary(loaderPath);
                }
            }
            catch
            {
                // Ignore extraction warnings
            }
        }

        private static Assembly OnResolveAssembly(object sender, ResolveEventArgs args)
        {
            string shortName = new AssemblyName(args.Name).Name;
            string resourceName = "dll/" + shortName + ".dll";
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName))
            {
                if (s == null) return null;
                byte[] buffer = new byte[s.Length];
                int read = 0;
                while (read < buffer.Length)
                {
                    int chunk = s.Read(buffer, read, buffer.Length - read);
                    if (chunk <= 0) break;
                    read += chunk;
                }
                return Assembly.Load(buffer);
            }
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void RunApplication()
        {
            try
            {
                CoreWebView2Environment.SetLoaderDllFolderPath(RuntimeDir);
            }
            catch
            {
                // Already set or loaded via LoadLibrary
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }

    #region Windows Shell COM Interop (Taskbar Progress & Modern Folder Picker)

    [ComImport]
    [Guid("ea1afb91-9e28-4b86-90e9-9e9f8a5eefaf")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ITaskbarList3
    {
        // ITaskbarList
        [PreserveSig] void HrInit();
        [PreserveSig] void AddTab(IntPtr hwnd);
        [PreserveSig] void DeleteTab(IntPtr hwnd);
        [PreserveSig] void ActivateTab(IntPtr hwnd);
        [PreserveSig] void SetActiveAlt(IntPtr hwnd);

        // ITaskbarList2
        [PreserveSig] void MarkFullscreenWindow(IntPtr hwnd, [MarshalAs(UnmanagedType.Bool)] bool fFullscreen);

        // ITaskbarList3
        [PreserveSig] void SetProgressValue(IntPtr hwnd, ulong ullCompleted, ulong ullTotal);
        [PreserveSig] void SetProgressState(IntPtr hwnd, TaskbarProgressBarState tbpFlags);
    }

    [ComImport]
    [Guid("56FDF344-FD6D-11d0-958A-006097C9A090")]
    [ClassInterface(ClassInterfaceType.None)]
    internal class TaskbarList { }

    internal enum TaskbarProgressBarState
    {
        NoProgress = 0,
        Indeterminate = 0x1,
        Normal = 0x2,
        Error = 0x4,
        Paused = 0x8
    }

    [ComImport]
    [Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
    internal class FileOpenDialogRCW { }

    [ComImport]
    [Guid("42f85136-db7e-439c-85f1-e4075d135fc8")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IFileOpenDialog
    {
        [PreserveSig] int Show([In] IntPtr parent);
        void SetFileTypes([In] uint cFileTypes, [In] IntPtr rgFilterSpec);
        void SetFileTypeIndex([In] uint iFileType);
        void GetFileTypeIndex(out uint piFileType);
        void Advise([In, MarshalAs(UnmanagedType.Interface)] IntPtr pfde, out uint pdwCookie);
        void Unadvise([In] uint dwCookie);
        void SetOptions([In] uint fos);
        void GetOptions(out uint pfos);
        void SetDefaultFolder([In, MarshalAs(UnmanagedType.Interface)] IShellItem psi);
        void SetFolder([In, MarshalAs(UnmanagedType.Interface)] IShellItem psi);
        void GetFolder([MarshalAs(UnmanagedType.Interface)] out IShellItem ppsi);
        void GetCurrentSelection([MarshalAs(UnmanagedType.Interface)] out IShellItem ppsi);
        void SetFileName([In, MarshalAs(UnmanagedType.LPWStr)] string pszName);
        void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
        void SetTitle([In, MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
        void SetOkButtonLabel([In, MarshalAs(UnmanagedType.LPWStr)] string pszText);
        void SetFileNameLabel([In, MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
        void GetResult([MarshalAs(UnmanagedType.Interface)] out IShellItem ppsi);
    }

    [ComImport]
    [Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IShellItem
    {
        void BindToHandler([In, MarshalAs(UnmanagedType.Interface)] IntPtr pbc, [In] ref Guid bhid, [In] ref Guid riid, out IntPtr ppv);
        void GetParent([MarshalAs(UnmanagedType.Interface)] out IShellItem ppsi);
        void GetDisplayName([In] uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
        void GetAttributes([In] uint sfgaoMask, out uint psfgaoAttribs);
        void Compare([In, MarshalAs(UnmanagedType.Interface)] IShellItem psi, [In] uint hint, out int piOrder);
    }

    #endregion

    internal sealed class MainForm : Form
    {
        #region Win32 API

        [DllImport("user32.dll")]
        private static extern bool ReleaseCapture();

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool FlashWindow(IntPtr hwnd, bool bInvert);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("gdi32.dll")]
        private static extern IntPtr CreateRoundRectRgn(int nLeftRect, int nTopRect, int nRightRect, int nBottomRect, int nWidthEllipse, int nHeightEllipse);

        [DllImport("user32.dll")]
        private static extern int SetWindowRgn(IntPtr hWnd, IntPtr hRgn, bool bRedraw);

        [DllImport("gdi32.dll")]
        private static extern bool DeleteObject(IntPtr hObject);

        [DllImport("shell32.dll")]
        private static extern int SHGetKnownFolderPath([MarshalAs(UnmanagedType.LPStruct)] Guid rfid, uint dwFlags, IntPtr hToken, out IntPtr ppszPath);

        [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
        private static extern void SHCreateItemFromParsingName(
            [In, MarshalAs(UnmanagedType.LPWStr)] string pszPath,
            [In] IntPtr pbc,
            [In, MarshalAs(UnmanagedType.LPStruct)] Guid riid,
            [Out, MarshalAs(UnmanagedType.Interface, IidParameterIndex = 2)] out IShellItem ppv);

        private static readonly Guid FOLDERID_Downloads = new Guid("374DE290-123F-4565-9164-39C4925E467B");

        #endregion

        private readonly WebView2 _webView;
        private readonly JavaScriptSerializer _json;
        private readonly HttpClient _httpClient;
        private ITaskbarList3 _taskbarList;

        private Rectangle? _restoreBounds;
        private Process _currentDownloadProcess;
        private Process _metadataProcess;
        private readonly object _processLock = new object();
        private readonly HashSet<string> _activeTempBatchFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.Style |= 0x00020000; // WS_MINIMIZEBOX for taskbar click minimize/restore
                return cp;
            }
        }

        private static readonly string[] ForbiddenFlagPrefixes = new string[]
        {
            "--exec",
            "--exec-before-download",
            "--config-locations",
            "--config-location",
            "--load-info-json",
            "--alias",
            "--plugin-dirs",
            "--plugin-dir"
        };

        private static readonly HashSet<string> FlagsWithValue = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "--proxy",
            "-f",
            "--format",
            "--merge-output-format",
            "--audio-format",
            "--audio-quality",
            "--concurrent-fragments",
            "--sponsorblock-remove",
            "-o",
            "--output",
            "--encoding",
            "--ffmpeg-location"
        };

        public MainForm()
        {
            _json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            _httpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
            _httpClient.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");

            Text = "Pulse DLP";
            AutoScaleMode = AutoScaleMode.None;
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.FromArgb(9, 9, 11);
            DoubleBuffered = true;

            float dpiScale = GetDpiScale();
            Rectangle workArea = Screen.PrimaryScreen.WorkingArea;
            int minW = Math.Min(workArea.Width, (int)Math.Round(1020.0f * dpiScale));
            int minH = Math.Min(workArea.Height, (int)Math.Round(760.0f * dpiScale));
            int initW = Math.Min(workArea.Width, (int)Math.Round(1280.0f * dpiScale));
            int initH = Math.Min(workArea.Height, (int)Math.Round(860.0f * dpiScale));
            int posX = workArea.Left + Math.Max(0, (workArea.Width - initW) / 2);
            int posY = workArea.Top + Math.Max(0, (workArea.Height - initH) / 2);

            MinimumSize = new Size(minW, minH);
            Bounds = new Rectangle(posX, posY, initW, initH);

            try
            {
                Icon appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (appIcon != null) Icon = appIcon;
            }
            catch { }

            _webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.FromArgb(9, 9, 11)
            };
            Controls.Add(_webView);

            Resize += (s, e) => ApplyRoundedCorners();
            Shown += (s, e) =>
            {
                ApplyRoundedCorners();
                InitTaskbarList();
                Task initTask = InitializeWebViewAsync();
            };
            Activated += (s, e) =>
            {
                try { FlashWindow(Handle, false); } catch { }
            };
            FormClosing += OnFormClosingCleanup;
        }

        private void InitTaskbarList()
        {
            try
            {
                var tbl = (ITaskbarList3)new TaskbarList();
                tbl.HrInit();
                _taskbarList = tbl;
            }
            catch
            {
                _taskbarList = null;
            }
        }

        private float GetDpiScale()
        {
            try
            {
                using (Graphics g = CreateGraphics())
                {
                    return g.DpiX / 96.0f;
                }
            }
            catch
            {
                return 1.0f;
            }
        }

        private void ApplyRoundedCorners()
        {
            if (IsDisposed || !IsHandleCreated) return;

            if (_restoreBounds.HasValue)
            {
                SetWindowRgn(Handle, IntPtr.Zero, true);
                return;
            }

            float dpiScale = GetDpiScale();

            int diameter = Math.Max(28, (int)Math.Round(56.0f * dpiScale));
            IntPtr hRgn = CreateRoundRectRgn(0, 0, Width + 1, Height + 1, diameter, diameter);
            if (hRgn != IntPtr.Zero)
            {
                if (SetWindowRgn(Handle, hRgn, true) == 0)
                {
                    DeleteObject(hRgn);
                }
            }
        }

        private void SetCustomMaximized(bool value)
        {
            if (value && !_restoreBounds.HasValue)
            {
                _restoreBounds = Bounds;
                Bounds = Screen.FromControl(this).WorkingArea;
            }
            else if (!value && _restoreBounds.HasValue)
            {
                Bounds = _restoreBounds.Value;
                _restoreBounds = null;
            }

            ApplyRoundedCorners();
            SendEventToRenderer("window:maximized", _restoreBounds.HasValue);
        }

        private async Task InitializeWebViewAsync()
        {
            try
            {
                var options = new CoreWebView2EnvironmentOptions("--disable-features=msSmartScreenProtection");
                var env = await CoreWebView2Environment.CreateAsync(null, Program.UserDataDir, options);
                await _webView.EnsureCoreWebView2Async(env);

                var settings = _webView.CoreWebView2.Settings;
                settings.AreDefaultContextMenusEnabled = false;
                settings.IsStatusBarEnabled = false;
                settings.IsZoomControlEnabled = false;
                settings.AreBrowserAcceleratorKeysEnabled = false;
                settings.IsGeneralAutofillEnabled = false;
                settings.IsPasswordAutosaveEnabled = false;

                _webView.CoreWebView2.AddWebResourceRequestedFilter("https://app.pulsedlp.local/*", CoreWebView2WebResourceContext.All);
                _webView.CoreWebView2.WebResourceRequested += OnWebResourceRequested;
                _webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
                _webView.CoreWebView2.NewWindowRequested += (s, e) =>
                {
                    e.Handled = true;
                    if (!string.IsNullOrEmpty(e.Uri) &&
                        (e.Uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
                         e.Uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase)))
                    {
                        OpenExternalUrl(e.Uri);
                    }
                };

                await _webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(GetPreloadBridgeScript());

                if (!string.IsNullOrEmpty(Program.SelfTestScreenshotPath))
                {
                    _webView.CoreWebView2.NavigationCompleted += async (s, ev) =>
                    {
                        try
                        {
                            await Task.Delay(1500);
                            string dir = Path.GetDirectoryName(Program.SelfTestScreenshotPath);
                            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                            using (FileStream fs = new FileStream(Program.SelfTestScreenshotPath, FileMode.Create, FileAccess.Write))
                            {
                                await _webView.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs);
                            }
                            string domCheck = await _webView.CoreWebView2.ExecuteScriptAsync(
                                "JSON.stringify({ width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio, hasApi: !!window.electronAPI, rootLen: document.getElementById('root') ? document.getElementById('root').innerHTML.length : 0, title: document.querySelector('h1') ? document.querySelector('h1').textContent : '' })");
                            File.WriteAllText(Program.SelfTestScreenshotPath + ".json", domCheck, Encoding.UTF8);
                        }
                        catch (Exception ex)
                        {
                            try { File.WriteAllText(Program.SelfTestScreenshotPath + ".err", ex.ToString(), Encoding.UTF8); } catch { }
                        }
                        finally
                        {
                            Close();
                        }
                    };
                }

                string devUrl = Environment.GetEnvironmentVariable("VITE_DEV_SERVER_URL");
                if (!string.IsNullOrEmpty(devUrl))
                {
                    _webView.CoreWebView2.Navigate(devUrl);
                }
                else
                {
                    _webView.CoreWebView2.Navigate("https://app.pulsedlp.local/index.html");
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Не удалось инициализировать системный компонент Microsoft Edge WebView2:\n\n" + ex.Message,
                    "Pulse DLP",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                Close();
            }
        }

        private void OnWebResourceRequested(object sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            try
            {
                Uri uri = new Uri(e.Request.Uri);
                if (!string.Equals(uri.Host, "app.pulsedlp.local", StringComparison.OrdinalIgnoreCase))
                    return;

                string rawPath = uri.AbsolutePath != null ? uri.AbsolutePath : "/";
                string path = Uri.UnescapeDataString(rawPath).TrimStart('/');
                if (string.IsNullOrEmpty(path)) path = "index.html";
                path = path.Replace('\\', '/');

                string resourceName = "web/" + path;
                using (Stream resourceStream = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName))
                {
                    if (resourceStream == null)
                    {
                        var empty = new MemoryStream(Encoding.UTF8.GetBytes("Not found"));
                        e.Response = _webView.CoreWebView2.Environment.CreateWebResourceResponse(empty, 404, "Not Found", "Content-Type: text/plain; charset=utf-8");
                        return;
                    }

                    var ms = new MemoryStream((int)resourceStream.Length);
                    resourceStream.CopyTo(ms);
                    ms.Position = 0;

                    string contentType = GetMimeType(path);
                    string headers = "Content-Type: " + contentType + "\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-cache";
                    e.Response = _webView.CoreWebView2.Environment.CreateWebResourceResponse(ms, 200, "OK", headers);
                }
            }
            catch
            {
                // Ignore resource errors
            }
        }

        private static string GetMimeType(string path)
        {
            string ext = Path.GetExtension(path).ToLowerInvariant();
            switch (ext)
            {
                case ".html": return "text/html; charset=utf-8";
                case ".js": return "application/javascript; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".png": return "image/png";
                case ".jpg":
                case ".jpeg": return "image/jpeg";
                case ".webp": return "image/webp";
                case ".svg": return "image/svg+xml";
                case ".ico": return "image/x-icon";
                case ".json": return "application/json; charset=utf-8";
                case ".woff2": return "font/woff2";
                case ".woff": return "font/woff";
                default: return "application/octet-stream";
            }
        }

        private static string GetPreloadBridgeScript()
        {
            return @"
(function() {
  const pending = new Map();
  const listeners = new Map();
  let nextId = 1;

  function addListener(channel, cb) {
    if (!listeners.has(channel)) listeners.set(channel, new Set());
    listeners.get(channel).add(cb);
    return () => {
      const set = listeners.get(channel);
      if (set) set.delete(cb);
    };
  }

  function invoke(channel, ...args) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      window.chrome.webview.postMessage(JSON.stringify({
        type: 'invoke',
        id: id,
        channel: channel,
        args: args
      }));
    });
  }

  function send(channel, ...args) {
    window.chrome.webview.postMessage(JSON.stringify({
      type: 'send',
      channel: channel,
      args: args
    }));
  }

  window.chrome.webview.addEventListener('message', (event) => {
    try {
      const msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (!msg) return;
      if (msg.type === 'reply') {
        const entry = pending.get(msg.id);
        if (entry) {
          pending.delete(msg.id);
          if (msg.error) entry.reject(new Error(msg.error));
          else entry.resolve(msg.result);
        }
      } else if (msg.type === 'event') {
        const set = listeners.get(msg.channel);
        if (set) {
          set.forEach((cb) => {
            try { cb(msg.data); } catch (err) { console.error(err); }
          });
        }
      }
    } catch (err) {
      console.error('IPC message error:', err);
    }
  });

  window.electronAPI = {
    minimize: () => send('window:minimize'),
    maximize: () => send('window:maximize'),
    close: () => send('window:close'),
    onMaximized: (cb) => addListener('window:maximized', cb),
    onMaximizeChange: (cb) => addListener('window:maximized', cb),
    onWindowLifecycle: (cb) => addListener('window:lifecycle', cb),

    readClipboard: () => invoke('clipboard:read-text'),
    getDownloadsDir: () => invoke('system:get-downloads-dir'),
    selectDirectory: (currentDir) => invoke('system:select-directory', currentDir),
    selectBatchFile: () => invoke('system:select-batch-file'),
    inspectBatchFile: (filePath) => invoke('system:inspect-batch-file', filePath),
    openPath: (targetPath, fallbackDir) => invoke('system:open-path', targetPath, fallbackDir),
    openExternal: (url) => send('system:open-external', url),

    saveThumbnail: (payload) => invoke('ytdlp:save-thumbnail', payload),
    getMetadata: (url, options) => invoke('ytdlp:get-metadata', url, options),
    startDownload: (args) => invoke('ytdlp:start-download', args),
    cancelDownload: () => invoke('ytdlp:cancel-download'),

    onDownloadProgress: (cb) => addListener('ytdlp:progress', cb),
    onDownloadCompleted: (cb) => addListener('ytdlp:completed', cb),
  };

  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    if (target.closest('.no-drag, button, input, textarea, select, a, [role=""button""]')) return;
    if (target.closest('.drag')) {
      send('window:drag');
    }
  });

  window.addEventListener('dblclick', (e) => {
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    if (target.closest('.no-drag, button, input, textarea, select, a, [role=""button""]')) return;
    if (target.closest('.drag')) {
      send('window:maximize');
    }
  });
})();
";
        }

        private async void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string raw;
            try
            {
                raw = e.TryGetWebMessageAsString();
            }
            catch
            {
                return;
            }

            if (string.IsNullOrEmpty(raw)) return;

            Dictionary<string, object> msg;
            try
            {
                msg = _json.Deserialize<Dictionary<string, object>>(raw);
            }
            catch
            {
                return;
            }

            if (msg == null) return;

            string type = GetString(msg, "type");
            string channel = GetString(msg, "channel");
            object[] args = GetObjectArray(msg, "args");

            if (type == "send")
            {
                HandleFireAndForget(channel, args);
                return;
            }

            if (type == "invoke")
            {
                int id = GetInt(msg, "id");
                try
                {
                    object result = await HandleInvokeAsync(channel, args);
                    SendReplyToRenderer(id, result, null);
                }
                catch (Exception ex)
                {
                    SendReplyToRenderer(id, null, ex.Message);
                }
            }
        }

        private void HandleFireAndForget(string channel, object[] args)
        {
            switch (channel)
            {
                case "window:drag":
                    ReleaseCapture();
                    SendMessage(Handle, 0xA1 /* WM_NCLBUTTONDOWN */, (IntPtr)0x2 /* HTCAPTION */, IntPtr.Zero);
                    break;

                case "window:minimize":
                    WindowState = FormWindowState.Minimized;
                    break;

                case "window:maximize":
                    SetCustomMaximized(!_restoreBounds.HasValue);
                    break;

                case "window:close":
                    Close();
                    break;

                case "system:open-external":
                    if (args.Length > 0)
                    {
                        string extUrl = args[0] as string;
                        if (extUrl != null)
                        {
                            OpenExternalUrl(extUrl);
                        }
                    }
                    break;
            }
        }

        private async Task<object> HandleInvokeAsync(string channel, object[] args)
        {
            switch (channel)
            {
                case "clipboard:read-text":
                    return ReadClipboardTextSafe();

                case "system:get-downloads-dir":
                    return GetDownloadsDir();

                case "system:select-directory":
                {
                    string currentDir = args.Length > 0 ? args[0] as string : null;
                    return SelectDirectoryDialog(currentDir);
                }

                case "system:select-batch-file":
                    return SelectBatchFileDialog();

                case "system:inspect-batch-file":
                {
                    string filePath = args.Length > 0 ? args[0] as string : null;
                    return InspectBatchFileContent(filePath);
                }

                case "system:open-path":
                {
                    string targetPath = args.Length > 0 ? args[0] as string : null;
                    string fallbackDir = args.Length > 1 ? args[1] as string : null;
                    return OpenSystemPath(targetPath, fallbackDir);
                }

                case "ytdlp:save-thumbnail":
                {
                    var payload = args.Length > 0 ? args[0] as Dictionary<string, object> : null;
                    return await SaveThumbnailAsync(payload);
                }

                case "ytdlp:get-metadata":
                {
                    string url = args.Length > 0 ? args[0] as string : null;
                    var options = args.Length > 1 ? args[1] as Dictionary<string, object> : null;
                    return await GetMetadataAsync(url, options);
                }

                case "ytdlp:start-download":
                {
                    string[] rawArgs = ExtractStringArray(args.Length > 0 ? args[0] : null);
                    return StartDownload(rawArgs);
                }

                case "ytdlp:cancel-download":
                    return CancelDownload();

                default:
                    return null;
            }
        }

        private void SendReplyToRenderer(int id, object result, string error)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                BeginInvoke(new Action(() => SendReplyToRenderer(id, result, error)));
                return;
            }

            try
            {
                if (_webView.CoreWebView2 == null) return;
                var payload = new Dictionary<string, object>
                {
                    { "type", "reply" },
                    { "id", id },
                    { "result", result }
                };
                if (!string.IsNullOrEmpty(error))
                {
                    payload["error"] = error;
                }
                string json = _json.Serialize(payload);
                _webView.CoreWebView2.PostWebMessageAsJson(json);
            }
            catch { }
        }

        private void SendEventToRenderer(string channel, object data)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                BeginInvoke(new Action(() => SendEventToRenderer(channel, data)));
                return;
            }

            try
            {
                if (_webView.CoreWebView2 == null) return;
                var payload = new Dictionary<string, object>
                {
                    { "type", "event" },
                    { "channel", channel },
                    { "data", data }
                };
                string json = _json.Serialize(payload);
                _webView.CoreWebView2.PostWebMessageAsJson(json);
            }
            catch { }
        }

        #region System Helpers (Clipboard, Paths, Dialogs, Taskbar)

        private static string ReadClipboardTextSafe()
        {
            try
            {
                if (Clipboard.ContainsText())
                {
                    string txt = Clipboard.GetText();
                    return txt != null ? txt : string.Empty;
                }
            }
            catch { }
            return string.Empty;
        }

        private static string GetDownloadsDir()
        {
            IntPtr pPath = IntPtr.Zero;
            try
            {
                if (SHGetKnownFolderPath(FOLDERID_Downloads, 0, IntPtr.Zero, out pPath) == 0 && pPath != IntPtr.Zero)
                {
                    string path = Marshal.PtrToStringUni(pPath);
                    if (!string.IsNullOrEmpty(path) && Directory.Exists(path))
                    {
                        return path;
                    }
                }
            }
            catch { }
            finally
            {
                if (pPath != IntPtr.Zero) Marshal.FreeCoTaskMem(pPath);
            }

            string fallback = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
            return fallback;
        }

        private string SelectDirectoryDialog(string currentDir)
        {
            string initialDir = (!string.IsNullOrEmpty(currentDir) && Directory.Exists(currentDir))
                ? currentDir
                : GetDownloadsDir();

            try
            {
                var dialog = (IFileOpenDialog)new FileOpenDialogRCW();
                uint options;
                dialog.GetOptions(out options);
                // FOS_PICKFOLDERS (0x20) | FOS_FORCEFILESYSTEM (0x40) | FOS_PATHMUSTEXIST (0x800)
                dialog.SetOptions(options | 0x20u | 0x40u | 0x800u);
                dialog.SetTitle("Выберите папку для сохранения загрузок");

                if (!string.IsNullOrEmpty(initialDir) && Directory.Exists(initialDir))
                {
                    Guid shellItemGuid = typeof(IShellItem).GUID;
                    IShellItem folderItem;
                    SHCreateItemFromParsingName(initialDir, IntPtr.Zero, shellItemGuid, out folderItem);
                    if (folderItem != null)
                    {
                        dialog.SetFolder(folderItem);
                    }
                }

                int hr = dialog.Show(Handle);
                if (hr == 0)
                {
                    IShellItem resultItem;
                    dialog.GetResult(out resultItem);
                    if (resultItem != null)
                    {
                        string selectedPath;
                        resultItem.GetDisplayName(0x80058000u, out selectedPath);
                        if (!string.IsNullOrEmpty(selectedPath))
                        {
                            return selectedPath;
                        }
                    }
                }
                return null;
            }
            catch
            {
                using (var fbd = new FolderBrowserDialog())
                {
                    fbd.Description = "Выберите папку для сохранения загрузок";
                    fbd.SelectedPath = initialDir;
                    fbd.ShowNewFolderButton = true;
                    if (fbd.ShowDialog(this) == DialogResult.OK && !string.IsNullOrEmpty(fbd.SelectedPath))
                    {
                        return fbd.SelectedPath;
                    }
                }
                return null;
            }
        }

        private object SelectBatchFileDialog()
        {
            try
            {
                using (var ofd = new OpenFileDialog())
                {
                    ofd.Title = "Выберите .txt файл со списком ссылок";
                    ofd.InitialDirectory = GetDownloadsDir();
                    ofd.Filter = "Текстовые файлы (.txt)|*.txt";
                    ofd.CheckFileExists = true;
                    ofd.Multiselect = false;
                    if (ofd.ShowDialog(this) == DialogResult.OK && !string.IsNullOrEmpty(ofd.FileName))
                    {
                        return InspectBatchFileContent(ofd.FileName);
                    }
                }
            }
            catch { }
            return null;
        }

        private const long MaxBatchFileBytes = 10L * 1024L * 1024L;

        private static bool IsSafeHttpUrl(string rawLine)
        {
            if (string.IsNullOrWhiteSpace(rawLine)) return false;
            string line = rawLine.Trim();
            if (line.StartsWith("-", StringComparison.Ordinal)) return false;

            foreach (char c in line)
            {
                if (char.IsWhiteSpace(c) || c < 0x20 || c == 0x7F ||
                    c == '"' || c == '\'' || c == '`' || c == '<' || c == '>')
                {
                    return false;
                }
            }

            if (!line.StartsWith("http://", StringComparison.OrdinalIgnoreCase) &&
                !line.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            Uri uri;
            if (!Uri.TryCreate(line, UriKind.Absolute, out uri)) return false;
            return (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps) &&
                   !string.IsNullOrEmpty(uri.Host);
        }

        private static List<string> ExtractSafeBatchUrls(string filePath)
        {
            if (string.IsNullOrEmpty(filePath) || !File.Exists(filePath)) return null;
            var fi = new FileInfo(filePath);
            if (fi.Length > MaxBatchFileBytes) return null;

            string raw = File.ReadAllText(filePath, Encoding.UTF8);
            if (raw.Length > 0 && raw[0] == '\uFEFF') raw = raw.Substring(1);
            string[] lines = raw.Split(new char[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
            var urls = new List<string>();
            foreach (string rawLine in lines)
            {
                string trimmed = rawLine.Trim();
                if (trimmed.Length == 0 || trimmed.StartsWith("#") || trimmed.StartsWith(";")) continue;
                if (IsSafeHttpUrl(trimmed))
                {
                    urls.Add(trimmed);
                }
            }
            return urls;
        }

        private string CreateSanitizedBatchFile(string filePath)
        {
            List<string> urls = ExtractSafeBatchUrls(filePath);
            if (urls == null)
            {
                throw new InvalidOperationException("Не удалось прочитать .txt файл со списком ссылок");
            }
            if (urls.Count == 0)
            {
                throw new InvalidOperationException("В выбранном .txt файле не найдено безопасных http/https ссылок");
            }

            string tmpPath = Path.Combine(Path.GetTempPath(), "pulse-dlp-batch-" + Guid.NewGuid().ToString("N") + ".txt");
            File.WriteAllText(tmpPath, string.Join("\n", urls) + "\n", new UTF8Encoding(false));
            lock (_processLock)
            {
                _activeTempBatchFiles.Add(tmpPath);
            }
            return tmpPath;
        }

        private void CleanupTempFiles(IEnumerable<string> files)
        {
            if (files == null) return;
            foreach (string f in files)
            {
                if (string.IsNullOrEmpty(f)) continue;
                lock (_processLock)
                {
                    _activeTempBatchFiles.Remove(f);
                }
                try
                {
                    if (File.Exists(f)) File.Delete(f);
                }
                catch { }
            }
        }

        private static object InspectBatchFileContent(string filePath)
        {
            try
            {
                List<string> urls = ExtractSafeBatchUrls(filePath);
                if (urls == null) return null;

                return new Dictionary<string, object>
                {
                    { "path", filePath },
                    { "name", Path.GetFileName(filePath) },
                    { "count", urls.Count },
                    { "sampleUrls", urls.Take(4).ToArray() }
                };
            }
            catch
            {
                return null;
            }
        }

        private static bool OpenSystemPath(string targetPath, string fallbackDir)
        {
            try
            {
                if (!string.IsNullOrEmpty(targetPath))
                {
                    if (Directory.Exists(targetPath))
                    {
                        Process.Start(new ProcessStartInfo("explorer.exe", QuoteArg(targetPath)) { UseShellExecute = true });
                        return true;
                    }

                    if (File.Exists(targetPath))
                    {
                        Process.Start(new ProcessStartInfo("explorer.exe", "/select," + QuoteArg(targetPath)) { UseShellExecute = true });
                        return true;
                    }

                    string parentDir = null;
                    try { parentDir = Path.GetDirectoryName(targetPath); } catch { }
                    if (!string.IsNullOrEmpty(parentDir) && Directory.Exists(parentDir))
                    {
                        Process.Start(new ProcessStartInfo("explorer.exe", QuoteArg(parentDir)) { UseShellExecute = true });
                        return true;
                    }
                }

                if (!string.IsNullOrEmpty(fallbackDir) && Directory.Exists(fallbackDir))
                {
                    Process.Start(new ProcessStartInfo("explorer.exe", QuoteArg(fallbackDir)) { UseShellExecute = true });
                    return true;
                }

                string downloads = GetDownloadsDir();
                Process.Start(new ProcessStartInfo("explorer.exe", QuoteArg(downloads)) { UseShellExecute = true });
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static void OpenExternalUrl(string url)
        {
            if (string.IsNullOrEmpty(url)) return;
            if (!url.StartsWith("https://", StringComparison.OrdinalIgnoreCase) &&
                !url.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch { }
        }

        private void SetTaskbarProgress(double value, string mode)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                BeginInvoke(new Action(() => SetTaskbarProgress(value, mode)));
                return;
            }

            if (_taskbarList == null || !IsHandleCreated) return;

            try
            {
                if (mode == "none" || value < 0)
                {
                    _taskbarList.SetProgressState(Handle, TaskbarProgressBarState.NoProgress);
                }
                else if (mode == "indeterminate")
                {
                    _taskbarList.SetProgressState(Handle, TaskbarProgressBarState.Indeterminate);
                }
                else if (mode == "error")
                {
                    _taskbarList.SetProgressState(Handle, TaskbarProgressBarState.Error);
                    _taskbarList.SetProgressValue(Handle, 100, 100);
                }
                else
                {
                    double clamped = Math.Max(0.0, Math.Min(1.0, value));
                    ulong completed = (ulong)Math.Round(clamped * 1000.0);
                    _taskbarList.SetProgressState(Handle, TaskbarProgressBarState.Normal);
                    _taskbarList.SetProgressValue(Handle, completed, 1000);
                }
            }
            catch { }
        }

        #endregion

        #region Binaries & Process Management

        private static string GetBinariesDir()
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            var candidates = new List<string> { baseDir };

            try
            {
                candidates.Add(Path.Combine(baseDir, "yt-dlp"));
                DirectoryInfo parent = Directory.GetParent(baseDir.TrimEnd('\\', '/'));
                if (parent != null)
                {
                    candidates.Add(parent.FullName);
                    candidates.Add(Path.Combine(parent.FullName, "yt-dlp"));
                }
            }
            catch { }

            candidates.Add(Path.Combine(baseDir, "resources"));
            candidates.Add(Environment.CurrentDirectory);

            foreach (string dir in candidates)
            {
                if (!string.IsNullOrEmpty(dir) && File.Exists(Path.Combine(dir, "yt-dlp.exe")))
                {
                    return dir;
                }
            }

            return baseDir;
        }

        private static string GetBinaryPath(string binaryName)
        {
            return Path.Combine(GetBinariesDir(), binaryName);
        }

        private static void KillProcessTree(Process proc)
        {
            if (proc == null) return;
            try
            {
                if (proc.HasExited) return;
            }
            catch
            {
                return;
            }

            try
            {
                var psi = new ProcessStartInfo("taskkill", "/pid " + proc.Id + " /T /F")
                {
                    CreateNoWindow = true,
                    UseShellExecute = false
                };
                using (Process killer = Process.Start(psi))
                {
                    if (killer != null) killer.WaitForExit(1500);
                }
            }
            catch
            {
                try { proc.Kill(); } catch { }
            }
        }

        private void OnFormClosingCleanup(object sender, FormClosingEventArgs e)
        {
            string[] tempCopy;
            lock (_processLock)
            {
                if (_currentDownloadProcess != null)
                {
                    KillProcessTree(_currentDownloadProcess);
                    _currentDownloadProcess = null;
                }
                if (_metadataProcess != null)
                {
                    KillProcessTree(_metadataProcess);
                    _metadataProcess = null;
                }
                tempCopy = _activeTempBatchFiles.ToArray();
            }
            CleanupTempFiles(tempCopy);
        }

        private static string QuoteArg(string arg)
        {
            if (string.IsNullOrEmpty(arg)) return "\"\"";
            bool needsQuotes = false;
            foreach (char c in arg)
            {
                if (char.IsWhiteSpace(c) || c == '"')
                {
                    needsQuotes = true;
                    break;
                }
            }
            if (!needsQuotes) return arg;

            var sb = new StringBuilder();
            sb.Append('"');
            int backslashes = 0;
            foreach (char c in arg)
            {
                if (c == '\\')
                {
                    backslashes++;
                }
                else if (c == '"')
                {
                    sb.Append('\\', backslashes * 2 + 1);
                    sb.Append('"');
                    backslashes = 0;
                }
                else
                {
                    if (backslashes > 0)
                    {
                        sb.Append('\\', backslashes);
                        backslashes = 0;
                    }
                    sb.Append(c);
                }
            }
            if (backslashes > 0)
            {
                sb.Append('\\', backslashes * 2);
            }
            sb.Append('"');
            return sb.ToString();
        }

        private static string JoinArgs(IEnumerable<string> args)
        {
            return string.Join(" ", args.Select(QuoteArg));
        }

        private List<string> SanitizeYtDlpArgs(string[] rawArgs, out List<string> tempFiles)
        {
            var safe = new List<string>();
            tempFiles = new List<string>();
            if (rawArgs == null) return safe;

            var positionalUrls = new List<string>();

            try
            {
                for (int i = 0; i < rawArgs.Length; i++)
                {
                    string arg = (rawArgs[i] != null ? rawArgs[i] : string.Empty).Trim();
                    if (string.IsNullOrEmpty(arg)) continue;
                    string lower = arg.ToLowerInvariant();

                    bool isForbidden = ForbiddenFlagPrefixes.Any(
                        prefix => lower == prefix || lower.StartsWith(prefix + "=", StringComparison.Ordinal));
                    if (isForbidden)
                    {
                        if (!arg.Contains("="))
                        {
                            i++;
                        }
                        continue;
                    }

                    string batchFilePath = null;
                    if (lower == "--batch-file" || lower == "-a")
                    {
                        batchFilePath = (i + 1 < rawArgs.Length && rawArgs[i + 1] != null) ? rawArgs[++i].Trim() : string.Empty;
                    }
                    else if (lower.StartsWith("--batch-file=", StringComparison.Ordinal))
                    {
                        batchFilePath = arg.Substring("--batch-file=".Length).Trim();
                    }
                    else if (lower.StartsWith("-a=", StringComparison.Ordinal))
                    {
                        batchFilePath = arg.Substring("-a=".Length).Trim();
                    }
                    else if (lower.StartsWith("-a", StringComparison.Ordinal) && arg.Length > 2)
                    {
                        batchFilePath = arg.Substring(2).Trim();
                    }

                    if (batchFilePath != null)
                    {
                        string sanitizedBatchPath = CreateSanitizedBatchFile(batchFilePath);
                        tempFiles.Add(sanitizedBatchPath);
                        safe.Add("--batch-file");
                        safe.Add(sanitizedBatchPath);
                        continue;
                    }

                    if (FlagsWithValue.Contains(lower))
                    {
                        if (i + 1 < rawArgs.Length && rawArgs[i + 1] != null)
                        {
                            string val = rawArgs[++i].Trim();
                            if (!string.IsNullOrEmpty(val))
                            {
                                safe.Add(arg);
                                safe.Add(val);
                            }
                        }
                        continue;
                    }

                    if (arg == "--")
                    {
                        for (int j = i + 1; j < rawArgs.Length; j++)
                        {
                            string rem = rawArgs[j] != null ? rawArgs[j].Trim() : string.Empty;
                            if (IsSafeHttpUrl(rem))
                            {
                                positionalUrls.Add(rem);
                            }
                        }
                        break;
                    }

                    if (!arg.StartsWith("-", StringComparison.Ordinal))
                    {
                        if (IsSafeHttpUrl(arg))
                        {
                            positionalUrls.Add(arg);
                        }
                        continue;
                    }

                    safe.Add(arg);
                }

                if (positionalUrls.Count > 0)
                {
                    safe.Add("--");
                    safe.AddRange(positionalUrls);
                }

                return safe;
            }
            catch
            {
                CleanupTempFiles(tempFiles);
                throw;
            }
        }

        private static string SanitizeFileName(string name)
        {
            if (string.IsNullOrEmpty(name)) return "cover";
            string cleaned = Regex.Replace(name, @"[<>:""/\\|?*\x00-\x1F]", "_");
            cleaned = Regex.Replace(cleaned, @"\s+", " ").Trim();
            return string.IsNullOrEmpty(cleaned) ? "cover" : cleaned;
        }

        #endregion

        #region Formatting & Parsing Helpers

        private static string FormatDuration(double? sec)
        {
            if (!sec.HasValue || double.IsNaN(sec.Value) || sec.Value <= 0) return null;
            int total = (int)Math.Floor(sec.Value);
            int h = total / 3600;
            int m = (total % 3600) / 60;
            int s = total % 60;
            return h > 0
                ? string.Format(CultureInfo.InvariantCulture, "{0}:{1:D2}:{2:D2}", h, m, s)
                : string.Format(CultureInfo.InvariantCulture, "{0:D2}:{1:D2}", m, s);
        }

        private static string FormatViewCount(double? views)
        {
            if (!views.HasValue || double.IsNaN(views.Value) || views.Value <= 0) return null;
            double v = views.Value;
            if (v >= 1000000000.0) return (v / 1000000000.0).ToString("0.0", CultureInfo.InvariantCulture) + "B";
            if (v >= 1000000.0) return (v / 1000000.0).ToString("0.0", CultureInfo.InvariantCulture) + "M";
            if (v >= 1000.0) return (v / 1000.0).ToString("0.0", CultureInfo.InvariantCulture) + "K";
            return ((long)v).ToString(CultureInfo.InvariantCulture);
        }

        private static string FormatBytes(double? bytes)
        {
            if (!bytes.HasValue || double.IsNaN(bytes.Value) || bytes.Value <= 0) return null;
            double mb = bytes.Value / (1024.0 * 1024.0);
            if (mb >= 1000.0) return (mb / 1024.0).ToString("0.00", CultureInfo.InvariantCulture) + " GB";
            if (mb >= 10.0) return Math.Round(mb).ToString("0", CultureInfo.InvariantCulture) + " MB";
            return mb.ToString("0.0", CultureInfo.InvariantCulture) + " MB";
        }

        private static string FormatMB(double mb)
        {
            if (double.IsNaN(mb) || double.IsInfinity(mb) || mb <= 0) return "0.0 MB";
            if (mb >= 1000.0) return (mb / 1024.0).ToString("0.00", CultureInfo.InvariantCulture) + " GB";
            if (mb >= 100.0) return mb.ToString("0", CultureInfo.InvariantCulture) + " MB";
            return mb.ToString("0.0", CultureInfo.InvariantCulture) + " MB";
        }

        private static double? ParseSizeToMB(string sizeStr)
        {
            if (string.IsNullOrEmpty(sizeStr)) return null;
            Match m = Regex.Match(sizeStr.Trim(), @"([\d.]+)\s*([A-Za-z]+)");
            if (!m.Success) return null;
            double val;
            if (!double.TryParse(m.Groups[1].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out val))
                return null;
            string unit = m.Groups[2].Value.ToLowerInvariant();
            if (unit.StartsWith("b")) return val / (1024.0 * 1024.0);
            if (unit.StartsWith("k")) return val / 1024.0;
            if (unit.StartsWith("m")) return val;
            if (unit.StartsWith("g")) return val * 1024.0;
            if (unit.StartsWith("t")) return val * 1024.0 * 1024.0;
            return val;
        }

        private static double? ParseSpeedToMBps(string speedStr)
        {
            if (string.IsNullOrEmpty(speedStr) || speedStr.IndexOf("unknown", StringComparison.OrdinalIgnoreCase) >= 0)
                return null;
            string clean = Regex.Replace(speedStr, @"/s$", "", RegexOptions.IgnoreCase).Trim();
            return ParseSizeToMB(clean);
        }

        private static double? ParseEtaToSeconds(string etaStr)
        {
            if (string.IsNullOrEmpty(etaStr) || etaStr.IndexOf("unknown", StringComparison.OrdinalIgnoreCase) >= 0)
                return null;
            string[] parts = etaStr.Trim().Split(':');
            if (parts.Length != 2 && parts.Length != 3) return null;
            int[] nums = new int[parts.Length];
            for (int i = 0; i < parts.Length; i++)
            {
                if (!int.TryParse(parts[i], NumberStyles.Integer, CultureInfo.InvariantCulture, out nums[i]))
                    return null;
            }
            if (nums.Length == 2) return nums[0] * 60 + nums[1];
            return nums[0] * 3600 + nums[1] * 60 + nums[2];
        }

        private static string FormatSpeedClean(double mbps)
        {
            if (double.IsNaN(mbps) || double.IsInfinity(mbps) || mbps <= 0) return string.Empty;
            if (mbps < 0.95)
            {
                return Math.Max(1, (int)Math.Round(mbps * 1024.0)).ToString(CultureInfo.InvariantCulture) + " KB/s";
            }
            return mbps.ToString("0.1", CultureInfo.InvariantCulture) + " MB/s";
        }

        #endregion

        #region Thumbnail, Metadata & Download IPC Handlers

        private async Task<object> SaveThumbnailAsync(Dictionary<string, object> payload)
        {
            try
            {
                string thumbnailUrl = GetString(payload, "thumbnailUrl");
                string title = GetString(payload, "title");
                string outputDir = GetString(payload, "outputDir");

                if (string.IsNullOrEmpty(thumbnailUrl))
                {
                    return new Dictionary<string, object>
                    {
                        { "success", false },
                        { "error", "Ссылка на обложку отсутствует" }
                    };
                }

                string dir = (!string.IsNullOrEmpty(outputDir) && Directory.Exists(outputDir))
                    ? outputDir
                    : GetDownloadsDir();
                string safeTitle = SanitizeFileName(string.IsNullOrEmpty(title) ? "Thumbnail" : title);

                var urlsToTry = new List<string>();
                Match ytMatch = Regex.Match(thumbnailUrl, @"/vi(?:_webp)?/([^/]+)/");
                if (ytMatch.Success && !string.IsNullOrEmpty(ytMatch.Groups[1].Value))
                {
                    string videoId = ytMatch.Groups[1].Value;
                    urlsToTry.Add("https://i.ytimg.com/vi/" + videoId + "/maxresdefault.jpg");
                    urlsToTry.Add("https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg");
                }
                if (!urlsToTry.Contains(thumbnailUrl))
                {
                    urlsToTry.Add(thumbnailUrl);
                }

                byte[] buffer = null;
                string ext = "jpg";

                foreach (string candidateUrl in urlsToTry)
                {
                    try
                    {
                        using (HttpResponseMessage resp = await _httpClient.GetAsync(candidateUrl))
                        {
                            if (resp.IsSuccessStatusCode)
                            {
                                string contentType = (resp.Content.Headers.ContentType != null && resp.Content.Headers.ContentType.MediaType != null)
                                    ? resp.Content.Headers.ContentType.MediaType
                                    : string.Empty;
                                if (contentType.IndexOf("webp", StringComparison.OrdinalIgnoreCase) >= 0) ext = "webp";
                                else if (contentType.IndexOf("png", StringComparison.OrdinalIgnoreCase) >= 0) ext = "png";
                                else ext = "jpg";

                                buffer = await resp.Content.ReadAsByteArrayAsync();
                                if (buffer != null && buffer.Length > 0)
                                    break;
                            }
                        }
                    }
                    catch
                    {
                        // Try next candidate
                    }
                }

                if (buffer == null || buffer.Length == 0)
                {
                    return new Dictionary<string, object>
                    {
                        { "success", false },
                        { "error", "Не удалось скачать изображение обложки" }
                    };
                }

                string outFile = Path.Combine(dir, safeTitle + " [Cover]." + ext);
                File.WriteAllBytes(outFile, buffer);

                return new Dictionary<string, object>
                {
                    { "success", true },
                    { "filePath", outFile }
                };
            }
            catch (Exception ex)
            {
                return new Dictionary<string, object>
                {
                    { "success", false },
                    { "error", ex.Message }
                };
            }
        }

        private Task<object> GetMetadataAsync(string url, Dictionary<string, object> options)
        {
            if (string.IsNullOrWhiteSpace(url))
            {
                return Task.FromResult<object>(new Dictionary<string, object>
                {
                    { "success", false },
                    { "error", "URL пустой" }
                });
            }

            string cleanUrl = url.Trim();
            if (!IsSafeHttpUrl(cleanUrl))
            {
                return Task.FromResult<object>(new Dictionary<string, object>
                {
                    { "success", false },
                    { "error", "Некорректный или небезопасный URL" }
                });
            }
            string binary = GetBinaryPath("yt-dlp.exe");
            string binariesDir = GetBinariesDir();

            lock (_processLock)
            {
                if (_metadataProcess != null)
                {
                    KillProcessTree(_metadataProcess);
                    _metadataProcess = null;
                }
            }

            var tcs = new TaskCompletionSource<object>();

            Task.Run(() =>
            {
                try
                {
                    var args = new List<string>
                    {
                        "--encoding", "utf-8",
                        "--ffmpeg-location", binariesDir,
                        "--dump-single-json",
                        "--no-warnings"
                    };

                    string proxy = GetString(options, "proxy");
                    if (!string.IsNullOrWhiteSpace(proxy))
                    {
                        args.Add("--proxy");
                        args.Add(proxy.Trim());
                    }

                    bool isPlaylist = GetBool(options, "isPlaylist");
                    if (isPlaylist)
                    {
                        args.Add("--flat-playlist");
                        args.Add("--yes-playlist");
                    }
                    else
                    {
                        args.Add("--no-playlist");
                    }

                    args.Add("--");
                    args.Add(cleanUrl);

                    var psi = new ProcessStartInfo(binary, JoinArgs(args))
                    {
                        CreateNoWindow = true,
                        UseShellExecute = false,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true,
                        StandardOutputEncoding = Encoding.UTF8,
                        StandardErrorEncoding = Encoding.UTF8
                    };
                    psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";

                    var proc = new Process { StartInfo = psi };
                    lock (_processLock)
                    {
                        _metadataProcess = proc;
                    }

                    proc.Start();

                    Task<string> stdoutTask = proc.StandardOutput.ReadToEndAsync();
                    Task<string> stderrTask = proc.StandardError.ReadToEndAsync();

                    proc.WaitForExit();
                    Task.WaitAll(stdoutTask, stderrTask);

                    lock (_processLock)
                    {
                        if (_metadataProcess == proc) _metadataProcess = null;
                    }

                    int code = proc.ExitCode;
                    string stdoutData = stdoutTask.Result != null ? stdoutTask.Result : string.Empty;
                    string stderrData = stderrTask.Result != null ? stderrTask.Result : string.Empty;

                    if (code != 0)
                    {
                        string errMessage = stderrData.Trim();
                        if (string.IsNullOrEmpty(errMessage))
                            errMessage = "yt-dlp завершился с кодом " + code;

                        tcs.TrySetResult(new Dictionary<string, object>
                        {
                            { "success", false },
                            { "error", errMessage }
                        });
                        return;
                    }

                    var json = _json.Deserialize<Dictionary<string, object>>(stdoutData.Trim());
                    if (json == null)
                    {
                        tcs.TrySetResult(new Dictionary<string, object>
                        {
                            { "success", false },
                            { "error", "Пустой ответ от yt-dlp" }
                        });
                        return;
                    }

                    string typeStr = GetString(json, "_type");
                    object[] entries = GetObjectArray(json, "entries");
                    bool isPlaylistObj = typeStr == "playlist" || (json.ContainsKey("entries") && entries.Length > 0);

                    double? durationSec = GetDouble(json, "duration");
                    if (!durationSec.HasValue && entries.Length > 0)
                    {
                        double totalEntrySec = 0;
                        foreach (object itemObj in entries)
                        {
                            var itemDict = itemObj as Dictionary<string, object>;
                            if (itemDict != null)
                            {
                                double? d = GetDouble(itemDict, "duration");
                                if (d.HasValue && d.Value > 0) totalEntrySec += d.Value;
                            }
                        }
                        if (totalEntrySec > 0) durationSec = totalEntrySec;
                    }

                    double? viewCount = GetDouble(json, "view_count");
                    double? filesizeApprox = GetDouble(json, "filesize_approx");
                    if (!filesizeApprox.HasValue) filesizeApprox = GetDouble(json, "filesize");

                    string thumbnail = GetString(json, "thumbnail");
                    if (string.IsNullOrEmpty(thumbnail))
                    {
                        object[] thumbs = GetObjectArray(json, "thumbnails");
                        if (thumbs.Length > 0)
                        {
                            var lastThumb = thumbs[thumbs.Length - 1] as Dictionary<string, object>;
                            if (lastThumb != null) thumbnail = GetString(lastThumb, "url");
                        }
                    }
                    if (string.IsNullOrEmpty(thumbnail) && entries.Length > 0)
                    {
                        var firstEntry = entries[0] as Dictionary<string, object>;
                        if (firstEntry != null)
                        {
                            thumbnail = GetString(firstEntry, "thumbnail");
                            if (string.IsNullOrEmpty(thumbnail))
                            {
                                object[] entryThumbs = GetObjectArray(firstEntry, "thumbnails");
                                if (entryThumbs.Length > 0)
                                {
                                    var lastEntryThumb = entryThumbs[entryThumbs.Length - 1] as Dictionary<string, object>;
                                    if (lastEntryThumb != null) thumbnail = GetString(lastEntryThumb, "url");
                                }
                            }
                        }
                    }

                    int? playlistCount = null;
                    List<Dictionary<string, object>> playlistEntries = null;

                    if (isPlaylistObj)
                    {
                        double? pc = GetDouble(json, "playlist_count");
                        playlistCount = pc.HasValue ? (int)pc.Value : entries.Length;

                        playlistEntries = new List<Dictionary<string, object>>();
                        int limit = Math.Min(4, entries.Length);
                        for (int i = 0; i < limit; i++)
                        {
                            var entryDict = entries[i] as Dictionary<string, object>;
                            string entryTitle = GetString(entryDict, "title");
                            if (string.IsNullOrEmpty(entryTitle)) entryTitle = "Трек #" + (i + 1);
                            double? entryDur = GetDouble(entryDict, "duration");

                            var entryInfo = new Dictionary<string, object>
                            {
                                { "index", i + 1 },
                                { "title", entryTitle }
                            };
                            SetIfNotNull(entryInfo, "durationFormatted", FormatDuration(entryDur));
                            playlistEntries.Add(entryInfo);
                        }
                    }

                    string vcodec = GetString(json, "vcodec");
                    string lowerUrl = cleanUrl.ToLowerInvariant();
                    bool isAudioOnly =
                        string.Equals(vcodec, "none", StringComparison.OrdinalIgnoreCase) ||
                        lowerUrl.Contains("music.youtube.com") ||
                        lowerUrl.Contains("soundcloud.com") ||
                        lowerUrl.Contains("bandcamp.com") ||
                        lowerUrl.Contains("spotify.com") ||
                        lowerUrl.Contains("mixcloud.com") ||
                        lowerUrl.Contains("music.apple.com") ||
                        Regex.IsMatch(cleanUrl, @"\.(mp3|flac|wav|ogg|m4a|aac|opus|wma)(\?.*)?$", RegexOptions.IgnoreCase);

                    string title = GetString(json, "title");
                    if (string.IsNullOrEmpty(title)) title = "Без названия";

                    string idStr = GetString(json, "id");
                    var data = new Dictionary<string, object>
                    {
                        { "id", idStr != null ? idStr : string.Empty },
                        { "url", cleanUrl },
                        { "title", title },
                        { "isPlaylist", isPlaylistObj },
                        { "isAudioOnly", isAudioOnly }
                    };

                    SetIfNotNull(data, "uploader", GetString(json, "uploader"));
                    SetIfNotNull(data, "channel", GetString(json, "channel"));
                    if (durationSec.HasValue) data["duration"] = durationSec.Value;
                    SetIfNotNull(data, "durationFormatted", FormatDuration(durationSec));
                    if (viewCount.HasValue) data["viewCount"] = viewCount.Value;
                    SetIfNotNull(data, "viewCountFormatted", FormatViewCount(viewCount));
                    SetIfNotNull(data, "thumbnail", thumbnail);
                    if (filesizeApprox.HasValue) data["filesizeApprox"] = filesizeApprox.Value;
                    SetIfNotNull(data, "filesizeApproxFormatted", FormatBytes(filesizeApprox));
                    if (playlistCount.HasValue) data["playlistCount"] = playlistCount.Value;
                    if (playlistEntries != null) data["playlistEntries"] = playlistEntries;

                    tcs.TrySetResult(new Dictionary<string, object>
                    {
                        { "success", true },
                        { "data", data }
                    });
                }
                catch (Exception ex)
                {
                    tcs.TrySetResult(new Dictionary<string, object>
                    {
                        { "success", false },
                        { "error", "Ошибка получения метаданных yt-dlp: " + ex.Message }
                    });
                }
            });

            return tcs.Task;
        }

        private object StartDownload(string[] rawArgs)
        {
            lock (_processLock)
            {
                if (_currentDownloadProcess != null)
                {
                    KillProcessTree(_currentDownloadProcess);
                    _currentDownloadProcess = null;
                }
            }

            string binary = GetBinaryPath("yt-dlp.exe");
            string binariesDir = GetBinariesDir();

            List<string> tempFiles = null;

            try
            {
                List<string> safeUserArgs = SanitizeYtDlpArgs(rawArgs, out tempFiles);
                var finalArgs = new List<string>
                {
                    "--encoding", "utf-8",
                    "--ffmpeg-location", binariesDir,
                    "--newline"
                };
                finalArgs.AddRange(safeUserArgs);

                var psi = new ProcessStartInfo(binary, JoinArgs(finalArgs))
                {
                    CreateNoWindow = true,
                    UseShellExecute = false,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    StandardOutputEncoding = Encoding.UTF8,
                    StandardErrorEncoding = Encoding.UTF8
                };
                psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";

                var proc = new Process
                {
                    StartInfo = psi,
                    EnableRaisingEvents = true
                };

                lock (_processLock)
                {
                    _currentDownloadProcess = proc;
                }

                SetTaskbarProgress(0.03, "indeterminate");

                string detectedOutputPath = null;
                var stderrBuffer = new StringBuilder();

                int? playlistIndex = null;
                int? playlistTotal = null;

                double? emaSpeedMBps = null;
                long lastTickMs = Environment.TickCount;
                double lastDownloadedMB = 0;
                string streamStageLabel = null;
                int streamCount = 0;

                var progressRegex = new Regex(
                    @"\[download\]\s+([\d.]+)%\s+of\s+~?\s*([\d.]+\s*[A-Za-z]+)(?:\s+at\s+([^\s]+(?:\s*B/s)?))?(?:\s+ETA\s+(\S+))?",
                    RegexOptions.IgnoreCase | RegexOptions.Compiled);
                var itemRegex = new Regex(
                    @"\[download\]\s+Downloading item\s+(\d+)\s+of\s+(\d+)",
                    RegexOptions.IgnoreCase | RegexOptions.Compiled);
                var destRegex = new Regex(
                    "\\[(?:download|Merger|ExtractAudio)\\]\\s+(?:Destination:\\s+|Merging formats into\\s+\")([^\"\\r\\n]+)",
                    RegexOptions.Compiled);
                var alreadyDownloadedRegex = new Regex(
                    @"\[download\]\s+(.+)\s+has already been downloaded",
                    RegexOptions.Compiled);

                proc.OutputDataReceived += (s, ev) =>
                {
                    if (string.IsNullOrWhiteSpace(ev.Data)) return;
                    string trimmed = ev.Data.Trim();

                    Match mItem = itemRegex.Match(trimmed);
                    if (mItem.Success)
                    {
                        int pIdx;
                        int pTot;
                        if (int.TryParse(mItem.Groups[1].Value, out pIdx)) playlistIndex = pIdx;
                        if (int.TryParse(mItem.Groups[2].Value, out pTot)) playlistTotal = pTot;
                        emaSpeedMBps = null;
                        lastDownloadedMB = 0;
                        streamCount = 0;
                        return;
                    }

                    Match mDest = destRegex.Match(trimmed);
                    if (mDest.Success && !string.IsNullOrEmpty(mDest.Groups[1].Value))
                    {
                        detectedOutputPath = mDest.Groups[1].Value.Trim().Trim('"', '\'');
                        if (trimmed.StartsWith("[download] Destination:", StringComparison.Ordinal))
                        {
                            streamCount++;
                            emaSpeedMBps = null;
                            lastDownloadedMB = 0;
                            lastTickMs = Environment.TickCount;
                            if (streamCount == 1)
                            {
                                streamStageLabel = "Поток 1 (Видео/Осн.)";
                            }
                            else if (streamCount >= 2)
                            {
                                streamStageLabel = "Поток 2 (Аудио)";
                            }
                        }
                        else if (trimmed.StartsWith("[Merger]", StringComparison.Ordinal))
                        {
                            streamStageLabel = "Склейка FFmpeg";
                        }
                        else if (trimmed.StartsWith("[ExtractAudio]", StringComparison.Ordinal))
                        {
                            streamStageLabel = "Конвертация аудио";
                        }
                    }

                    Match mAlready = alreadyDownloadedRegex.Match(trimmed);
                    if (mAlready.Success && !string.IsNullOrEmpty(mAlready.Groups[1].Value))
                    {
                        detectedOutputPath = mAlready.Groups[1].Value.Trim();
                    }

                    Match mProgress = progressRegex.Match(trimmed);
                    if (mProgress.Success)
                    {
                        double rawPct;
                        if (!double.TryParse(mProgress.Groups[1].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out rawPct))
                            return;

                        double percent = Math.Max(0.0, Math.Min(100.0, rawPct));
                        string rawTotalStr = Regex.Replace(mProgress.Groups[2].Value, @"\s+", "");
                        string rawSpeedStr = mProgress.Groups[3].Success ? mProgress.Groups[3].Value : string.Empty;
                        string rawEtaStr = mProgress.Groups[4].Success ? mProgress.Groups[4].Value : string.Empty;

                        double? totalMB = ParseSizeToMB(rawTotalStr);
                        long nowMs = Environment.TickCount;
                        double dtSec = Math.Max(0.05, (nowMs - lastTickMs) / 1000.0);

                        double? downloadedMB = null;
                        string downloadedStr = string.Empty;
                        string formattedTotalStr = rawTotalStr.Replace("iB", "B");

                        if (totalMB.HasValue && totalMB.Value > 0)
                        {
                            downloadedMB = (percent / 100.0) * totalMB.Value;
                            downloadedStr = FormatMB(downloadedMB.Value);
                            formattedTotalStr = FormatMB(totalMB.Value);
                        }

                        double? instantSpeedMBps = ParseSpeedToMBps(rawSpeedStr);
                        if (!instantSpeedMBps.HasValue &&
                            downloadedMB.HasValue &&
                            downloadedMB.Value > lastDownloadedMB &&
                            dtSec > 0.1)
                        {
                            instantSpeedMBps = (downloadedMB.Value - lastDownloadedMB) / dtSec;
                        }

                        if (instantSpeedMBps.HasValue && instantSpeedMBps.Value > 0)
                        {
                            emaSpeedMBps = !emaSpeedMBps.HasValue
                                ? instantSpeedMBps.Value
                                : emaSpeedMBps.Value * 0.65 + instantSpeedMBps.Value * 0.35;
                        }

                        if (downloadedMB.HasValue)
                        {
                            lastDownloadedMB = downloadedMB.Value;
                        }
                        lastTickMs = nowMs;

                        double? ytdlpEtaSec = ParseEtaToSeconds(rawEtaStr);
                        double? computedEtaSec = null;

                        if (totalMB.HasValue && downloadedMB.HasValue && emaSpeedMBps.HasValue && emaSpeedMBps.Value > 0.01)
                        {
                            double remainingMB = Math.Max(0.0, totalMB.Value - downloadedMB.Value);
                            computedEtaSec = remainingMB / emaSpeedMBps.Value;
                        }

                        double? finalEtaSec = null;
                        if (ytdlpEtaSec.HasValue && computedEtaSec.HasValue)
                        {
                            finalEtaSec = ytdlpEtaSec.Value * 0.5 + computedEtaSec.Value * 0.5;
                        }
                        else if (ytdlpEtaSec.HasValue)
                        {
                            finalEtaSec = ytdlpEtaSec.Value;
                        }
                        else if (computedEtaSec.HasValue)
                        {
                            finalEtaSec = computedEtaSec.Value;
                        }

                        string cleanSpeed = emaSpeedMBps.HasValue
                            ? FormatSpeedClean(emaSpeedMBps.Value)
                            : (!string.IsNullOrEmpty(rawSpeedStr) && rawSpeedStr.IndexOf("unknown", StringComparison.OrdinalIgnoreCase) < 0)
                                ? rawSpeedStr.Replace("iB/s", "B/s")
                                : string.Empty;

                        string formattedFinalEta = (finalEtaSec.HasValue && finalEtaSec.Value >= 0)
                            ? FormatDuration(Math.Max(1.0, Math.Round(finalEtaSec.Value)))
                            : null;

                        string cleanEta = percent >= 99.9
                            ? "00:00"
                            : (formattedFinalEta != null ? formattedFinalEta : (finalEtaSec.HasValue && finalEtaSec.Value >= 0 ? "00:01" : string.Empty));

                        double overallProgress = (playlistTotal.HasValue && playlistIndex.HasValue && playlistTotal.Value > 1)
                            ? (playlistIndex.Value - 1 + percent / 100.0) / playlistTotal.Value
                            : percent / 100.0;

                        SetTaskbarProgress(Math.Max(0.02, overallProgress), "normal");

                        var progressPayload = new Dictionary<string, object>
                        {
                            { "percent", percent },
                            { "speed", cleanSpeed },
                            { "eta", cleanEta },
                            { "downloadedStr", downloadedStr },
                            { "totalStr", formattedTotalStr },
                            { "rawLine", trimmed }
                        };
                        if (playlistIndex.HasValue) progressPayload["playlistIndex"] = playlistIndex.Value;
                        if (playlistTotal.HasValue) progressPayload["playlistTotal"] = playlistTotal.Value;
                        SetIfNotNull(progressPayload, "streamStage", streamStageLabel);

                        SendEventToRenderer("ytdlp:progress", progressPayload);
                    }
                };

                proc.ErrorDataReceived += (s, ev) =>
                {
                    if (!string.IsNullOrEmpty(ev.Data))
                    {
                        lock (stderrBuffer)
                        {
                            stderrBuffer.AppendLine(ev.Data);
                        }
                    }
                };

                proc.Exited += (s, ev) =>
                {
                    CleanupTempFiles(tempFiles);
                    bool isCurrent;
                    lock (_processLock)
                    {
                        isCurrent = (_currentDownloadProcess == proc);
                        if (isCurrent) _currentDownloadProcess = null;
                    }

                    if (!isCurrent) return;

                    int exitCode = -1;
                    try { exitCode = proc.ExitCode; } catch { }

                    if (exitCode == 0)
                    {
                        SetTaskbarProgress(-1, "none");
                        BeginInvoke(new Action(() =>
                        {
                            try
                            {
                                if (!IsDisposed && GetForegroundWindow() != Handle)
                                {
                                    FlashWindow(Handle, true);
                                }
                            }
                            catch { }
                        }));

                        var completedPayload = new Dictionary<string, object>
                        {
                            { "success", true }
                        };
                        SetIfNotNull(completedPayload, "outputPath", detectedOutputPath);
                        SendEventToRenderer("ytdlp:completed", completedPayload);
                    }
                    else
                    {
                        SetTaskbarProgress(1, "error");
                        Task.Delay(3500).ContinueWith(_ => SetTaskbarProgress(-1, "none"));

                        string errorMsg;
                        lock (stderrBuffer)
                        {
                            errorMsg = stderrBuffer.ToString().Trim();
                        }
                        if (string.IsNullOrEmpty(errorMsg))
                        {
                            errorMsg = "Процесс yt-dlp завершился с кодом ошибки " + exitCode;
                        }

                        SendEventToRenderer("ytdlp:completed", new Dictionary<string, object>
                        {
                            { "success", false },
                            { "error", errorMsg }
                        });
                    }
                };

                proc.Start();
                proc.BeginOutputReadLine();
                proc.BeginErrorReadLine();

                return new Dictionary<string, object> { { "started", true } };
            }
            catch (Exception ex)
            {
                CleanupTempFiles(tempFiles);
                SetTaskbarProgress(-1, "none");
                return new Dictionary<string, object>
                {
                    { "started", false },
                    { "error", ex.Message }
                };
            }
        }

        private object CancelDownload()
        {
            SetTaskbarProgress(-1, "none");
            Process toKill = null;
            lock (_processLock)
            {
                if (_currentDownloadProcess != null)
                {
                    toKill = _currentDownloadProcess;
                    _currentDownloadProcess = null;
                }
            }

            if (toKill != null)
            {
                KillProcessTree(toKill);
                return new Dictionary<string, object> { { "cancelled", true } };
            }

            return new Dictionary<string, object> { { "cancelled", false } };
        }

        #endregion

        #region Dictionary Extraction Utilities

        private static void SetIfNotNull(Dictionary<string, object> dict, string key, object val)
        {
            if (val != null)
            {
                string s = val as string;
                if (s != null && string.IsNullOrEmpty(s)) return;
                dict[key] = val;
            }
        }

        private static string GetString(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict == null || !dict.TryGetValue(key, out val) || val == null)
                return null;
            return Convert.ToString(val, CultureInfo.InvariantCulture);
        }

        private static int GetInt(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict == null || !dict.TryGetValue(key, out val) || val == null)
                return 0;
            try { return Convert.ToInt32(val, CultureInfo.InvariantCulture); }
            catch { return 0; }
        }

        private static double? GetDouble(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict == null || !dict.TryGetValue(key, out val) || val == null)
                return null;
            try { return Convert.ToDouble(val, CultureInfo.InvariantCulture); }
            catch { return null; }
        }

        private static bool GetBool(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict == null || !dict.TryGetValue(key, out val) || val == null)
                return false;
            try { return Convert.ToBoolean(val, CultureInfo.InvariantCulture); }
            catch { return false; }
        }

        private static object[] GetObjectArray(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict == null || !dict.TryGetValue(key, out val) || val == null)
                return new object[0];
            object[] arr = val as object[];
            if (arr != null) return arr;
            ArrayList list = val as ArrayList;
            if (list != null) return list.ToArray();
            IEnumerable enumerable = val as IEnumerable;
            if (enumerable != null && !(val is string))
            {
                return enumerable.Cast<object>().ToArray();
            }
            return new object[0];
        }

        private static string[] ExtractStringArray(object val)
        {
            if (val == null) return new string[0];
            string[] sArr = val as string[];
            if (sArr != null) return sArr;
            IEnumerable enumerable = val as IEnumerable;
            if (enumerable != null && !(val is string))
            {
                var list = new List<string>();
                foreach (object item in enumerable)
                {
                    if (item != null) list.Add(Convert.ToString(item, CultureInfo.InvariantCulture));
                }
                return list.ToArray();
            }
            return new string[0];
        }

        #endregion
    }
}
