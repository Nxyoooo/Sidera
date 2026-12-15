// Test-Treiber für die ASCOM-Brücke: Kamera, Fokussierer, Filterrad und Montierung als COM-Objekte.
// Windows-CI: mit regasm /codebase registrieren und im ASCOM-Profil eintragen (siehe .github/workflows/ascom.yml).
// Linux/Mono: die Brücke lädt die Klassen direkt (Übersetzung mit -define:SIDERA_TEST).
// C# 5 (Compiler aus .NET Framework 4).
using System;
using System.Runtime.InteropServices;

namespace SideraTest
{
    static class Err
    {
        public static COMException NotConnected() { return new COMException("Nicht verbunden", unchecked((int)0x80040407)); }
        public static COMException NotImplemented(string what) { return new COMException(what + " wird nicht unterstützt", unchecked((int)0x80040400)); }
        public static COMException Invalid(string what) { return new COMException("Ungültiger Wert: " + what, unchecked((int)0x80040401)); }
        public static COMException Parked() { return new COMException("Montierung ist geparkt", unchecked((int)0x80040408)); }
        public static COMException Operation(string what) { return new COMException(what, unchecked((int)0x8004040B)); }
    }

#if !FOCUSER32
    [ComVisible(true), Guid("5f0d6a4e-7c51-4d0e-9a1b-51de0a000001"), ProgId("Sidera.Test.Camera"), ClassInterface(ClassInterfaceType.AutoDispatch)]
    public class Camera
    {
        bool connected, exposing, light = true; DateTime end; short binX = 1, binY = 1, gain = 100; double setTemp = -10, temp = 15; bool cooler;
        void Need() { if (!connected) throw Err.NotConnected(); }
        public bool Connected { get { return connected; } set { connected = value; } }
        public string Name { get { return "Sidera Testkamera"; } }
        public string Description { get { return "Testkamera für die ASCOM-Brücke"; } }
        public int CameraXSize { get { Need(); return 64; } }
        public int CameraYSize { get { Need(); return 48; } }
        public int MaxADU { get { Need(); return 65535; } }
        public short SensorType { get { Need(); return 0; } }
        public short BayerOffsetX { get { return 0; } }
        public short BayerOffsetY { get { return 0; } }
        public double PixelSizeX { get { return 3.76; } }
        public double PixelSizeY { get { return 3.76; } }
        public short MaxBinX { get { return 4; } }
        public short MaxBinY { get { return 4; } }
        public short BinX { get { return binX; } set { Need(); if (value < 1 || value > 4) throw Err.Invalid("BinX"); binX = value; } }
        public short BinY { get { return binY; } set { Need(); if (value < 1 || value > 4) throw Err.Invalid("BinY"); binY = value; } }
        public int NumX { get; set; }
        public int NumY { get; set; }
        public int StartX { get; set; }
        public int StartY { get; set; }
        public short Gain { get { return gain; } set { Need(); if (value < 0 || value > 300) throw Err.Invalid("Gain"); gain = value; } }
        public short GainMin { get { return 0; } }
        public short GainMax { get { return 300; } }
        public bool CanSetCCDTemperature { get { return true; } }
        public double SetCCDTemperature { get { return setTemp; } set { setTemp = value; } }
        public double CCDTemperature { get { temp += ((cooler ? setTemp : 15) - temp) * 0.5; return temp; } }
        public bool CoolerOn { get { return cooler; } set { cooler = value; } }
        public double ExposureMin { get { return 0.001; } }
        public double ExposureMax { get { return 3600; } }
        public bool CanAbortExposure { get { return true; } }
        public void StartExposure(double Duration, bool Light)
        {
            Need(); if (Duration < 0) throw Err.Invalid("Duration");
            light = Light; end = DateTime.UtcNow.AddSeconds(Duration); exposing = true;
        }
        public bool ImageReady { get { Need(); return exposing && DateTime.UtcNow >= end; } }
        public short CameraState { get { return (short)(exposing && DateTime.UtcNow < end ? 2 : 0); } }
        public void AbortExposure() { exposing = false; }
        // Muster: Wert = 1000 + 100·x + y (Light) bzw. 50 (Dark) – so prüft der Test die [x,y]-Reihenfolge
        public object ImageArray
        {
            get
            {
                Need(); if (!ImageReady) throw Err.Operation("Kein Bild vorhanden");
                int w = 64 / binX, h = 48 / binY; var a = new int[w, h];
                for (int x = 0; x < w; x++) for (int y = 0; y < h; y++) a[x, y] = light ? 1000 + 100 * x + y : 50;
                return a;
            }
        }
        public void SetupDialog() { }
    }

#endif
#if FOCUSER32
    // eigener Build nur mit diesem Fokussierer, nur für 32 Bit registriert → prüft den 32-Bit-Hilfsprozess
    [ComVisible(true), Guid("5f0d6a4e-7c51-4d0e-9a1b-51de0a000005"), ProgId("Sidera.Test.Focuser32"), ClassInterface(ClassInterfaceType.AutoDispatch)]
    public class Focuser32
#else
    [ComVisible(true), Guid("5f0d6a4e-7c51-4d0e-9a1b-51de0a000002"), ProgId("Sidera.Test.Focuser"), ClassInterface(ClassInterfaceType.AutoDispatch)]
    public class Focuser
#endif
    {
        bool connected; int from = 20000, target = 20000; DateTime t0 = DateTime.UtcNow;
        void Need() { if (!connected) throw Err.NotConnected(); }
        int Now() { double s = (DateTime.UtcNow - t0).TotalSeconds * 20000; int d = target - from; return Math.Abs(d) <= s ? target : from + (int)(Math.Sign(d) * s); }
        public bool Connected { get { return connected; } set { connected = value; } }
        public string Name { get { return "Sidera Testfokussierer"; } }
        public bool Absolute { get { return true; } }
        public int MaxStep { get { return 50000; } }
        public int MaxIncrement { get { return 50000; } }
        public int Position { get { Need(); return Now(); } }
        public bool IsMoving { get { Need(); return Now() != target; } }
        public double Temperature { get { throw Err.NotImplemented("Temperature"); } }
        public void Move(int Position) { Need(); if (Position < 0 || Position > 50000) throw Err.Invalid("Position"); from = Now(); target = Position; t0 = DateTime.UtcNow; }
        public void Halt() { from = target = Now(); }
    }

#if !FOCUSER32
    [ComVisible(true), Guid("5f0d6a4e-7c51-4d0e-9a1b-51de0a000003"), ProgId("Sidera.Test.FilterWheel"), ClassInterface(ClassInterfaceType.AutoDispatch)]
    public class FilterWheel
    {
        bool connected; short pos; DateTime until = DateTime.MinValue;
        void Need() { if (!connected) throw Err.NotConnected(); }
        public bool Connected { get { return connected; } set { connected = value; } }
        public string Name { get { return "Sidera Testfilterrad"; } }
        public string[] Names { get { Need(); return new[] { "L", "R", "G", "B", "Ha" }; } }
        public int[] FocusOffsets { get { return new[] { 0, 10, 20, 30, 40 }; } }
        public short Position
        {
            get { Need(); return DateTime.UtcNow < until ? (short)-1 : pos; }
            set { Need(); if (value < 0 || value > 4) throw Err.Invalid("Position"); if (value != pos) until = DateTime.UtcNow.AddMilliseconds(400); pos = value; }
        }
    }

    [ComVisible(true), Guid("5f0d6a4e-7c51-4d0e-9a1b-51de0a000004"), ProgId("Sidera.Test.Telescope"), ClassInterface(ClassInterfaceType.AutoDispatch)]
    public class Telescope
    {
        bool connected, tracking, parked = true; double ra = 2, dec = 89, tra, tdec; DateTime slewEnd = DateTime.MinValue, guideEnd = DateTime.MinValue; double rate0, rate1;
        void Need() { if (!connected) throw Err.NotConnected(); }
        void Upd() { if (slewEnd != DateTime.MinValue && DateTime.UtcNow >= slewEnd) { ra = tra; dec = tdec; slewEnd = DateTime.MinValue; } }
        public bool Connected { get { return connected; } set { connected = value; } }
        public string Name { get { return "Sidera Testmontierung"; } }
        public double RightAscension { get { Need(); Upd(); return ra; } }
        public double Declination { get { Need(); Upd(); return dec; } }
        public double Altitude { get { return 45; } }
        public bool Slewing { get { Need(); Upd(); return slewEnd != DateTime.MinValue || rate0 != 0 || rate1 != 0; } }
        public bool Tracking { get { return tracking; } set { Need(); if (parked) throw Err.Parked(); tracking = value; } }
        public bool AtPark { get { return parked; } }
        public bool CanPark { get { return true; } }
        public bool CanPulseGuide { get { return true; } }
        public bool IsPulseGuiding { get { return DateTime.UtcNow < guideEnd; } }
        public double GuideRateRightAscension { get { return 0.5 * 15.041 / 3600; } }
        public double GuideRateDeclination { get { return 0.5 * 15.041 / 3600; } }
        public double FocalLength { get { return 0.4; } }
        public int EquatorialSystem { get { return 2; } }
        public void Park() { Need(); tracking = false; parked = true; ra = 2; dec = 89; }
        public void Unpark() { Need(); parked = false; }
        public void SlewToCoordinatesAsync(double RightAscension, double Declination)
        {
            Need(); if (parked) throw Err.Parked();
            if (RightAscension < 0 || RightAscension >= 24 || Declination < -90 || Declination > 90) throw Err.Invalid("Koordinaten");
            tra = RightAscension; tdec = Declination; slewEnd = DateTime.UtcNow.AddMilliseconds(600);
        }
        public void SyncToCoordinates(double RightAscension, double Declination) { Need(); ra = RightAscension; dec = Declination; }
        public void AbortSlew() { Upd(); slewEnd = DateTime.MinValue; rate0 = rate1 = 0; }
        public void PulseGuide(int Direction, int Duration) { Need(); if (Direction < 0 || Direction > 3) throw Err.Invalid("Direction"); guideEnd = DateTime.UtcNow.AddMilliseconds(Duration); }
        public void MoveAxis(int Axis, double Rate) { Need(); if (Axis == 0) rate0 = Rate; else if (Axis == 1) rate1 = Rate; else throw Err.Invalid("Axis"); }
        public bool CanMoveAxis(int Axis) { return Axis == 0 || Axis == 1; }
    }
#endif
}
