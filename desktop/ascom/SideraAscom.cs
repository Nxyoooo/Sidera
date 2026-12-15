// Sidera – Brücke zu ASCOM-Treibern (Windows, COM)
// Liest eine JSON-Anfrage je Zeile von stdin und antwortet je Zeile auf stdout. Wird vom Hauptprozess des
// Desktop-Programms gestartet (desktop/ascom_bridge.js), einmal als 64-Bit- und bei Bedarf als 32-Bit-Prozess.
// Sicherheit: nur ProgIDs, die im ASCOM-Profil als Treiber eingetragen sind, und nur eine feste Liste von
// ASCOM-Eigenschaften und -Methoden (keine Action/CommandString, keine beliebigen COM-Objekte).
// Bauen: node desktop/scripts/build-ascom.js (csc aus .NET Framework 4)
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

static class SideraAscom
{
    const int Version = 1;
    static readonly string[] DeviceTypes = { "Camera", "Telescope", "Focuser", "FilterWheel" };

    // erlaubte Eigenschaften (nur lesen) – Name in ASCOM-Schreibweise
    static readonly string[] Readable = {
        "Connected", "Name", "Description", "DriverInfo", "DriverVersion", "InterfaceVersion",
        // Kamera
        "CameraXSize", "CameraYSize", "MaxADU", "SensorType", "SensorName", "BayerOffsetX", "BayerOffsetY", "Gain", "GainMin", "GainMax",
        "Offset", "OffsetMin", "OffsetMax", "CanSetCCDTemperature", "CCDTemperature", "SetCCDTemperature", "CoolerOn", "CoolerPower",
        "MaxBinX", "MaxBinY", "BinX", "BinY", "NumX", "NumY", "StartX", "StartY", "PixelSizeX", "PixelSizeY", "ExposureMin", "ExposureMax",
        "ImageReady", "CameraState", "PercentCompleted", "CanAbortExposure", "CanStopExposure", "ElectronsPerADU", "FullWellCapacity", "HasShutter",
        "LastExposureDuration", "LastExposureStartTime", "ReadoutMode",
        // Fokussierer
        "Position", "IsMoving", "MaxStep", "MaxIncrement", "Absolute", "Temperature", "StepSize", "TempComp", "TempCompAvailable",
        // Filterrad
        "Names", "FocusOffsets",
        // Montierung
        "RightAscension", "Declination", "Altitude", "Azimuth", "Tracking", "AtPark", "AtHome", "Slewing", "CanPark", "CanUnpark",
        "CanSlew", "CanSlewAsync", "CanSync", "CanSetTracking", "CanPulseGuide", "IsPulseGuiding", "GuideRateRightAscension", "GuideRateDeclination",
        "FocalLength", "ApertureDiameter", "EquatorialSystem", "SiderealTime", "SiteLatitude", "SiteLongitude", "SiteElevation", "SideOfPier",
        "TargetRightAscension", "TargetDeclination", "UTCDate", "AlignmentMode"
    };
    // erlaubte Eigenschaften zum Setzen mit ihrem Typ
    static readonly Dictionary<string, Type> Writable = new Dictionary<string, Type>(StringComparer.OrdinalIgnoreCase) {
        { "Connected", typeof(bool) }, { "BinX", typeof(short) }, { "BinY", typeof(short) }, { "NumX", typeof(int) }, { "NumY", typeof(int) },
        { "StartX", typeof(int) }, { "StartY", typeof(int) }, { "Gain", typeof(short) }, { "Offset", typeof(int) }, { "SetCCDTemperature", typeof(double) },
        { "CoolerOn", typeof(bool) }, { "ReadoutMode", typeof(short) }, { "Tracking", typeof(bool) }, { "Position", typeof(short) },
        { "TargetRightAscension", typeof(double) }, { "TargetDeclination", typeof(double) }, { "TempComp", typeof(bool) }
    };
    // erlaubte Methoden mit den Typen ihrer Argumente (Aufzählungen als int)
    static readonly Dictionary<string, Type[]> Methods = new Dictionary<string, Type[]>(StringComparer.OrdinalIgnoreCase) {
        { "StartExposure", new[] { typeof(double), typeof(bool) } }, { "AbortExposure", new Type[0] }, { "StopExposure", new Type[0] },
        { "Move", new[] { typeof(int) } }, { "Halt", new Type[0] },
        { "SlewToCoordinatesAsync", new[] { typeof(double), typeof(double) } }, { "SyncToCoordinates", new[] { typeof(double), typeof(double) } },
        { "AbortSlew", new Type[0] }, { "Park", new Type[0] }, { "Unpark", new Type[0] }, { "FindHome", new Type[0] },
        { "PulseGuide", new[] { typeof(int), typeof(int) } }, { "MoveAxis", new[] { typeof(int), typeof(double) } }, { "CanMoveAxis", new[] { typeof(int) } }
    };
    static readonly Dictionary<string, string> ReadableMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    // ASCOM-Schreibweise aller erlaubten Namen (die Seite schickt Alpaca-Namen in Kleinschreibung)
    static readonly Dictionary<string, string> Canon = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

    class Dev { public object Obj; public string Type; public string ProgId; }
    static readonly Dictionary<int, Dev> Handles = new Dictionary<int, Dev>();
    static int nextHandle = 1;
    static readonly JavaScriptSerializer J = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static string tmpDir;
    static TextWriter output;

    [STAThread]
    static int Main(string[] args)
    {
        foreach (var n in Readable) { ReadableMap[n] = n; Canon[n] = n; }
        foreach (var n in Writable.Keys) Canon[n] = n;
        foreach (var n in Methods.Keys) Canon[n] = n;
        var utf8 = new UTF8Encoding(false);
        var input = new StreamReader(Console.OpenStandardInput(), utf8);
        output = new StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true, NewLine = "\n" };
        tmpDir = Path.Combine(Path.GetTempPath(), "sidera-ascom");
        Directory.CreateDirectory(tmpDir);

        // stdin in einem Hintergrund-Thread lesen; der Haupt-Thread (STA) ruft die Treiber auf und pumpt Fenstermeldungen
        var queue = new ConcurrentQueue<string>();
        var signal = new AutoResetEvent(false);
        bool eof = false;
        var reader = new Thread(() => {
            try { string l; while ((l = input.ReadLine()) != null) { if (l.Length > 1000000) continue; queue.Enqueue(l); signal.Set(); } }
            catch (Exception) { }
            eof = true; signal.Set();
        }) { IsBackground = true };
        reader.Start();
        Send(new Dictionary<string, object> { { "ready", true }, { "bits", IntPtr.Size * 8 }, { "version", Version } });

        while (true)
        {
            string line;
            while (queue.TryDequeue(out line)) Handle(line);
            if (eof && queue.IsEmpty) break;
#if !SIDERA_TEST
            Application.DoEvents(); // manche Treiber brauchen Fenstermeldungen (Timer, Dialoge)
#endif
            signal.WaitOne(15);
        }
        // Programmende: Geräte trennen und freigeben
        foreach (var d in Handles.Values)
        {
            try { Invoke(d.Obj, "Connected", BindingFlags.SetProperty, new object[] { false }); } catch (Exception) { }
            try { Marshal.ReleaseComObject(d.Obj); } catch (Exception) { }
        }
        return 0;
    }

    static void Send(object o) { lock (output) output.WriteLine(J.Serialize(o)); }

    static void Handle(string line)
    {
        object id = null;
        try
        {
            var req = J.DeserializeObject(line) as Dictionary<string, object>;
            if (req == null) throw new ArgumentException("Ungültige Anfrage");
            req.TryGetValue("id", out id);
            var value = Do(req);
            Send(new Dictionary<string, object> { { "id", id }, { "ok", true }, { "value", value } });
        }
        catch (Exception ex)
        {
            var e = Unwrap(ex);
            int hr = e is COMException ? ((COMException)e).ErrorCode : Marshal.GetHRForException(e);
            int num = (hr & unchecked((int)0xFFFFF000)) == unchecked((int)0x80040000) && (hr & 0xFFF) >= 0x400 ? (hr & 0xFFF) : 0x500;
            if (e is NotSupportedException || e is MissingMethodException) num = 0x400;
            Send(new Dictionary<string, object> { { "id", id }, { "ok", false }, { "error", (e.Message ?? "Fehler").Trim() }, { "number", num }, { "hr", hr } });
        }
    }

    static Exception Unwrap(Exception e)
    {
        while ((e is TargetInvocationException || e is AggregateException) && e.InnerException != null) e = e.InnerException;
        return e;
    }

    static string Str(Dictionary<string, object> r, string k)
    {
        object v; if (!r.TryGetValue(k, out v) || v == null) return null;
        var s = v as string; if (s == null) throw new ArgumentException("Ungültiger Wert: " + k);
        return s;
    }

    static object Do(Dictionary<string, object> r)
    {
        switch (Str(r, "op"))
        {
            case "ping": return "pong";
            case "list": return ListDrivers();
            case "choose": return Choose(Str(r, "type"), Str(r, "progid"));
            case "setup": SetupDialog(Str(r, "type"), Str(r, "progid")); return true;
            case "create": return Create(Str(r, "type"), Str(r, "progid"));
            case "get": return Get(HandleOf(r), Str(r, "member"));
            case "set": Set(HandleOf(r), Str(r, "member"), r.ContainsKey("value") ? r["value"] : null); return true;
            case "call": return Call(HandleOf(r), Str(r, "member"), r.ContainsKey("args") ? r["args"] as object[] : null);
            case "image": return Image(HandleOf(r));
            case "release": Release(HandleOf(r)); return true;
            default: throw new ArgumentException("Unbekannter Befehl");
        }
    }

    // ---------- Treiberliste aus dem ASCOM-Profil (32-Bit-Registrierung) ----------
    static string CanonType(string t)
    {
        foreach (var d in DeviceTypes) if (string.Equals(d, t, StringComparison.OrdinalIgnoreCase)) return d;
        throw new ArgumentException("Unbekannter Gerätetyp: " + t);
    }
    static List<Dictionary<string, object>> ListDrivers()
    {
        var list = new List<Dictionary<string, object>>();
        using (var hklm = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry32))
            foreach (var t in DeviceTypes)
                using (var k = hklm.OpenSubKey(@"SOFTWARE\ASCOM\" + t + " Drivers"))
                {
                    if (k == null) continue;
                    foreach (var progId in k.GetSubKeyNames())
                        using (var sub = k.OpenSubKey(progId))
                        {
                            var name = sub == null ? null : sub.GetValue("") as string;
                            list.Add(new Dictionary<string, object> { { "type", t.ToLowerInvariant() }, { "progid", progId }, { "name", string.IsNullOrEmpty(name) ? progId : name } });
                        }
                }
#if SIDERA_TEST
        // Nur im Test-Build: Klassen aus einer Test-Assembly statt aus der Registrierung (Linux/Mono)
        foreach (var t in TestTypes())
        {
            var pid = (ProgIdAttribute)Attribute.GetCustomAttribute(t, typeof(ProgIdAttribute));
            list.Add(new Dictionary<string, object> { { "type", t.Name.ToLowerInvariant() }, { "progid", pid.Value }, { "name", pid.Value } });
        }
#endif
        return list;
    }
#if SIDERA_TEST
    static IEnumerable<Type> TestTypes()
    {
        var p = Environment.GetEnvironmentVariable("SIDERA_ASCOM_TEST_ASSEMBLY");
        if (string.IsNullOrEmpty(p)) yield break;
        foreach (var t in Assembly.LoadFrom(p).GetTypes())
            if (Attribute.GetCustomAttribute(t, typeof(ProgIdAttribute)) != null) yield return t;
    }
#endif
    static void CheckDriver(string type, string progId)
    {
        type = CanonType(type);
        if (string.IsNullOrEmpty(progId) || progId.Length > 200) throw new ArgumentException("Ungültiger Treiber");
        foreach (var d in ListDrivers())
            if ((string)d["type"] == type.ToLowerInvariant() && string.Equals((string)d["progid"], progId, StringComparison.OrdinalIgnoreCase)) return;
        throw new ArgumentException("Kein ASCOM-Treiber: " + progId);
    }
    static object NewObject(string progId)
    {
#if SIDERA_TEST
        foreach (var tt in TestTypes())
            if (((ProgIdAttribute)Attribute.GetCustomAttribute(tt, typeof(ProgIdAttribute))).Value == progId) return Activator.CreateInstance(tt);
#endif
        var t = Type.GetTypeFromProgID(progId, false);
        if (t == null) throw new COMException("Treiber nicht registriert: " + progId, unchecked((int)0x80040154));
        return Activator.CreateInstance(t);
    }

    // ASCOM-Auswahlfenster (mit „Eigenschaften …“ zum Einrichten des Treibers)
    static string Choose(string type, string current)
    {
        type = CanonType(type);
        object chooser;
        try { chooser = NewObject("ASCOM.Utilities.Chooser"); }
        catch (Exception) { throw new InvalidOperationException("ASCOM-Plattform nicht installiert (ascom-standards.org)"); }
        try
        {
            Invoke(chooser, "DeviceType", BindingFlags.SetProperty, new object[] { type });
            var r = Invoke(chooser, "Choose", BindingFlags.InvokeMethod, new object[] { current ?? "" }) as string;
            return r ?? "";
        }
        finally { Marshal.ReleaseComObject(chooser); }
    }
    static void SetupDialog(string type, string progId)
    {
        CheckDriver(type, progId);
        foreach (var d in Handles.Values) if (string.Equals(d.ProgId, progId, StringComparison.OrdinalIgnoreCase)) { Invoke(d.Obj, "SetupDialog", BindingFlags.InvokeMethod, new object[0]); return; }
        var o = NewObject(progId);
        try { Invoke(o, "SetupDialog", BindingFlags.InvokeMethod, new object[0]); }
        finally { Marshal.ReleaseComObject(o); }
    }

    static int Create(string type, string progId)
    {
        CheckDriver(type, progId);
        var o = NewObject(progId);
        int h = nextHandle++;
        Handles[h] = new Dev { Obj = o, Type = CanonType(type), ProgId = progId };
        return h;
    }
    static Dev HandleOf(Dictionary<string, object> r)
    {
        object v; Dev d;
        if (!r.TryGetValue("h", out v) || !(v is int) || !Handles.TryGetValue((int)v, out d)) throw new ArgumentException("Unbekanntes Gerät");
        return d;
    }
    static void Release(Dev d)
    {
        foreach (var kv in new List<KeyValuePair<int, Dev>>(Handles)) if (kv.Value == d) Handles.Remove(kv.Key);
        try { Marshal.ReleaseComObject(d.Obj); } catch (Exception) { }
    }

    static object Invoke(object o, string name, BindingFlags how, object[] args)
    {
        return o.GetType().InvokeMember(name, how | BindingFlags.Public | BindingFlags.Instance, null, o, args);
    }

    static object Get(Dev d, string member)
    {
        string name;
        if (member == null || !ReadableMap.TryGetValue(member, out name)) throw new NotSupportedException("Nicht erlaubt: " + member);
        return ToJson(Invoke(d.Obj, name, BindingFlags.GetProperty, null));
    }
    static void Set(Dev d, string member, object value)
    {
        Type t;
        if (member == null || !Writable.TryGetValue(member, out t)) throw new NotSupportedException("Nicht erlaubt: " + member);
        Invoke(d.Obj, Canon[member], BindingFlags.SetProperty, new[] { Coerce(value, t) });
    }
    static object Call(Dev d, string member, object[] args)
    {
        Type[] types;
        if (member == null || !Methods.TryGetValue(member, out types)) throw new NotSupportedException("Nicht erlaubt: " + member);
        args = args ?? new object[0];
        if (args.Length != types.Length) throw new ArgumentException("Falsche Anzahl Argumente für " + member);
        var a = new object[args.Length];
        for (int i = 0; i < args.Length; i++) a[i] = Coerce(args[i], types[i]);
        return ToJson(Invoke(d.Obj, Canon[member], BindingFlags.InvokeMethod, a));
    }
    static object Coerce(object v, Type t)
    {
        if (v == null) throw new ArgumentException("Wert fehlt");
        if (t == typeof(bool)) { if (v is bool) return v; throw new ArgumentException("Wahrheitswert erwartet"); }
        if (v is bool || v is string) throw new ArgumentException("Zahl erwartet");
        double x = Convert.ToDouble(v);
        if (double.IsNaN(x) || double.IsInfinity(x)) throw new ArgumentException("Ungültige Zahl");
        if (t == typeof(double)) return x;
        if (t == typeof(int)) return checked((int)Math.Round(x));
        if (t == typeof(short)) return checked((short)Math.Round(x));
        throw new ArgumentException("Typ nicht unterstützt");
    }
    // Rückgabewerte JSON-tauglich machen (Zahlen, Text, Wahrheitswerte, einfache Listen, Datum)
    static object ToJson(object v)
    {
        if (v == null || v is bool || v is string) return v;
        if (v is DateTime) return ((DateTime)v).ToUniversalTime().ToString("o");
        if (v is double) { var d = (double)v; return double.IsNaN(d) || double.IsInfinity(d) ? null : (object)d; }
        if (v is float) return ToJson((double)(float)v);
        if (v is Enum) return Convert.ToInt32(v);
        if (v.GetType().IsPrimitive || v is decimal) return Convert.ToDouble(v);
        var arr = v as Array;
        if (arr != null && arr.Rank == 1 && arr.Length <= 10000)
        {
            var list = new List<object>();
            foreach (var x in arr) list.Add(ToJson(x));
            return list;
        }
        var en = v as System.Collections.IEnumerable; // z. B. ArrayList der Filternamen
        if (en != null)
        {
            var list = new List<object>(); int n = 0;
            foreach (var x in en) { if (++n > 10000) break; list.Add(ToJson(x)); }
            return list;
        }
        return v.ToString();
    }

    // ---------- Bild: als Alpaca-ImageBytes in eine temporäre Datei (der Hauptprozess liest und löscht sie) ----------
    static Dictionary<string, object> Image(Dev d)
    {
        var a = Invoke(d.Obj, "ImageArray", BindingFlags.GetProperty, null) as Array;
        if (a == null || (a.Rank != 2 && a.Rank != 3)) throw new InvalidOperationException("Kein Bild vom Treiber");
        int w = a.GetLength(0), h = a.GetLength(1), planes = a.Rank == 3 ? a.GetLength(2) : 1;
        if (w <= 0 || h <= 0 || w > 100000 || h > 100000 || planes < 1 || planes > 4 || (long)w * h * planes > 600000000L) throw new InvalidOperationException("Bildgröße ungültig");
        long n = (long)w * h * planes;
        var et = a.GetType().GetElementType();
        int elemType; byte[] data;
        if (et == typeof(int))
        {
            // Speicherreihenfolge von int[x,y(,p)] entspricht ImageBytes ([x][y][p]); passt alles in 16 Bit → halbe Datenmenge
            var src = new int[n]; Buffer.BlockCopy(a, 0, src, 0, (int)(n * 4));
            bool fits16 = true; for (long i = 0; i < n; i++) if (src[i] < 0 || src[i] > 65535) { fits16 = false; break; }
            if (fits16) { elemType = 8; data = new byte[n * 2]; for (long i = 0; i < n; i++) { data[2 * i] = (byte)src[i]; data[2 * i + 1] = (byte)(src[i] >> 8); } }
            else { elemType = 2; data = new byte[n * 4]; Buffer.BlockCopy(src, 0, data, 0, data.Length); }
        }
        else if (et == typeof(short) || et == typeof(ushort)) { elemType = et == typeof(short) ? 1 : 8; data = new byte[n * 2]; Buffer.BlockCopy(a, 0, data, 0, data.Length); }
        else if (et == typeof(double)) { elemType = 3; data = new byte[n * 8]; Buffer.BlockCopy(a, 0, data, 0, data.Length); }
        else if (et == typeof(float)) { elemType = 4; data = new byte[n * 4]; Buffer.BlockCopy(a, 0, data, 0, data.Length); }
        else
        {
            // z. B. Variant-Felder älterer Treiber: Wert für Wert umwandeln
            elemType = 3; data = new byte[n * 8]; long i = 0;
            foreach (var x in a) { var b = BitConverter.GetBytes(Convert.ToDouble(x)); Buffer.BlockCopy(b, 0, data, (int)(8 * i++), 8); }
        }
        var header = new int[] { 1, 0, 0, 0, 44, elemType == 1 || elemType == 8 ? 2 : elemType, elemType, a.Rank, w, h, a.Rank == 3 ? planes : 0 };
        var file = Path.Combine(tmpDir, "img-" + Guid.NewGuid().ToString("N") + ".bin");
        using (var fs = new FileStream(file, FileMode.CreateNew, FileAccess.Write))
        {
            var hb = new byte[44]; Buffer.BlockCopy(header, 0, hb, 0, 44); fs.Write(hb, 0, 44); fs.Write(data, 0, data.Length);
        }
        return new Dictionary<string, object> { { "file", file }, { "w", w }, { "h", h }, { "planes", planes }, { "bytes", 44L + data.Length } };
    }
}
