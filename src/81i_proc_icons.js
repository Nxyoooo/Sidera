// =====================================================================
//  Prozess-Symbole: ein Strich-Symbol (20×20, currentColor) für jeden
//  Prozess – im Prozess-Explorer, in Dialogköpfen, Menüs, Erklärungen
//  und auf Process-Icons. Fehlt ein Eintrag, gilt das Kategorie-Symbol.
// =====================================================================

const PROC_ICO = (() => {
  const F = 'fill="currentColor" stroke="none"';
  const P = (d, extra = '') => `<path d="${d}"${extra ? ' ' + extra : ''}/>`;
  const faint = d => P(d, 'opacity=".45"');
  const dash = d => P(d, 'stroke-dasharray="2 2"');
  const C = (x, y, r, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}"${extra ? ' ' + extra : ''}/>`;
  const dot = (x, y, r = 1) => C(x, y, r, F);
  const R = (x, y, w, h, rx = 1.5, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"${extra ? ' ' + extra : ''}/>`;
  // vierzackiger Stern (Funkeln) – Sterne, KI, „automatisch“
  const sp = (x, y, r) => `<path ${F} d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z"/>`;
  const spO = (x, y, r) => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z"/>`;
  const axes = P('M3 3v14h14');
  const frame = R(3, 3, 14, 14);
  const stack = P('M6 3h9.5A1.5 1.5 0 0 1 17 4.5V14') + P('M3.5 5.5h9A1.5 1.5 0 0 1 14 7v9.5') ; // Stapel hinter einem Bild
  const front = R(2.5, 8, 9, 9.5, 1.2);
  const venn = C(7.6, 8, 3.8) + C(12.4, 8, 3.8) + C(10, 12.2, 3.8);
  const layers = P('M10 3l7 3.5-7 3.5-7-3.5z') + P('M3 10l7 3.5 7-3.5') + P('M3 13.5l7 3.5 7-3.5');
  const comet = C(13.5, 6.5, 2.4) + P('M11.6 8.4L4 16M12.6 9.2L7.5 16.5M10.8 7.4L3.5 12.5');
  const saturn = C(10, 9, 4) + P('M5.2 11.6C2.6 13 1.8 14.6 3 15.4c1.6 1.1 6.4-.4 10.6-3.2s7-6 5.4-7.1c-.8-.5-2.4-.3-4.3.4');
  const jupiter = C(10, 9, 6) + P('M4.3 7.2h11.4M4.3 10.8h11.4');
  const checker = (x, y, s, n) => { let o = ''; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2 === 0) o += `<rect x="${x + i * s}" y="${y + j * s}" width="${s}" height="${s}" ${F} opacity=".55"/>`; return o; };
  const bolt = P('M11.5 2.5L6 10.5h4l-1.5 7 6-8.5h-4z');
  const nebula = P('M5 15.5a3.5 3.5 0 0 1-.4-7A4.8 4.8 0 0 1 13.8 7a3.4 3.4 0 0 1 1.7 6.5c-.4 1.2-1.5 2-2.8 2z');
  return {
    // ---------- Intensität & Stretch ----------
    HistogramTransformation: P('M4 13V10M7 13V6M10 13V3.5M13 13V7.5M16 13V10.5') + P('M2.5 13.5h15') + P('M4 15.5l1.2 2H2.8zM10 15.5l1.2 2H8.8zM16 15.5l1.2 2h-2.4z', F),
    ScreenTransferFunction: R(2.5, 3, 15, 10.5) + P('M7.5 17.5h5M10 13.5v4') + P('M5 11.5c2.5 0 2.5-6 10-6.5'),
    CurvesTransformation: frame + faint('M7.7 3v14M12.3 3v14M3 7.7h14M3 12.3h14') + P('M3 17c5 0 4-7 7-7s2-7 7-7') + dot(10, 10, 1.3),
    ArcsinhStretch: axes + P('M3 17c.8-6 4-9.5 12-10.5') + sp(15.5, 4, 2.2),
    GeneralizedHyperbolicStretch: axes + P('M3 16.5c4 0 4.5-1 6-4.5s2.5-8 8-8.5') + dash('M9.5 3.5v13'),
    MaskedStretch: axes + P('M5 17v-2h2v-2.5h2v-3h2V6.5h2v-2h2V3'),
    LocalHistogramEqualization: frame + P('M10 3v14M3 10h14') + P('M5 8.2l1-3 1 1.6 1-2.6M12 15.2l1-3 1 1.6 1-2.6') + faint('M12 8.2h3.5M5 15.2h3.5'),
    HDRMultiscaleTransform: C(10, 10, 7.5) + C(10, 10, 4) + P('M10 6a4 4 0 0 0 0 8z', F),
    Invert: frame + P('M3 17L17 3v12.5a1.5 1.5 0 0 1-1.5 1.5z', F),
    Rescale: P('M4 3h12M4 17h12') + P('M10 6v8M7.5 8.5L10 6l2.5 2.5M7.5 11.5L10 14l2.5-2.5'),
    Binarize: P('M3 15h7V5h7') + faint('M3 17h14') + dash('M10 2.5v15'),
    AutoHistogram: P('M5 15V11M8 15V6.5M11 15V8.5M14 15V12') + P('M2.5 6v11M17.5 6v11') + P('M2.5 17h15') + sp(15, 4, 2.3),
    AdaptiveStretch: axes + P('M3 16.5c2.5 0 3.5-7 6.5-9s5-2.5 7.5-2.8') + C(9.5, 7.5, 1.8),
    ExponentialTransformation: axes + P('M3 16c6.5 0 10-3 13.5-12.5'),
    DigitalDevelopment: R(2.5, 3, 15, 14, 1.2) + P('M5 5v.01M8 5v.01M11 5v.01M14 5v.01M5 15v.01M8 15v.01M11 15v.01M14 15v.01', 'stroke-width="2"') + P('M4.5 12.5c3 0 4-4 11-4.5'),
    MultiscaleAdaptiveStretch: axes + faint('M3 13h14M3 9h14M3 5h14') + P('M3 16.5c3-.5 4.5-3 6-6s3.5-5 8-5.5'),
    SampleFormatConversion: R(2.5, 6, 5, 8, 1) + R(12.5, 3, 5, 14, 1) + faint('M12.5 6.5h5M12.5 10h5M12.5 13.5h5M2.5 10h5') + P('M8.5 10h3M10 8.5l1.5 1.5-1.5 1.5'),
    HDRComposition: stack + front + P('M7 9.5v7.5H3.7a1.2 1.2 0 0 1-1.2-1.2V9.2A1.2 1.2 0 0 1 3.7 8H7z', F),
    GradientHDRComposition: stack + front + P('M4.5 10.8h5L7 15z'),
    GradientHDRCompression: P('M6 4.5h8L10 13z') + P('M1.5 9h3M3 7.5L4.5 9 3 10.5M18.5 9h-3M17 7.5L15.5 9l1.5 1.5') + faint('M3 16.5h14'),
    ToneCurve: P('M3 17h14') + P('M3 15.5c4 0 5-1.5 7-5s3-6.5 7-7') + dot(10, 10.5, 1.4) + faint('M3 3v14'),
    RawDevelop: C(10, 10, 7.5) + P('M10 2.5l3.6 6.2M17.2 8.2l-7.1.3M14.4 16.1l-3.8-6M5.8 16.6l3.5-6.3M2.8 11.8l7.1-.1M5.3 4.1l3.7 5.9'),
    // ---------- Farbe & Kanäle ----------
    BackgroundNeutralization: P('M2.5 7h4.5M2.5 11h4.5M2.5 14.5h4.5') + P('M8.5 10.5h3M10.5 9l1.5 1.5-1.5 1.5') + P('M13 10.5h4.5', 'stroke-width="2.6"'),
    ColorCalibration: P('M10 3v13M6.5 17h7M4 6h12') + P('M4 6l-2 5h4zM16 6l-2 5h4z') + sp(10, 3, 1.6),
    AssistedColorCalibration: P('M5 3v14M10 3v14M15 3v14') + R(3.2, 11, 3.6, 2.4, .8, F) + R(8.2, 6, 3.6, 2.4, .8, F) + R(13.2, 9, 3.6, 2.4, .8, F),
    SCNR: C(7.6, 8, 3.8) + C(12.4, 8, 3.8) + C(10, 12.2, 3.8, 'stroke-dasharray="2 1.6"') + P('M14.5 16h4', 'stroke-width="1.8"'),
    LinearFit: P('M3 16.5L17 4') + dot(5, 13) + dot(7.5, 13.5) + dot(8.5, 10) + dot(11, 9.8) + dot(12.5, 6.5) + dot(15, 7.2),
    ChannelExtraction: R(2.5, 6.5, 7, 7, 1.2) + P('M12 4.5h5.5M12 10h5.5M12 15.5h5.5') + P('M9.5 10l2.5-5.5M9.5 10H12M9.5 10l2.5 5.5'),
    ChannelCombination: P('M2.5 4.5H8M2.5 10H8M2.5 15.5H8') + R(10.5, 6.5, 7, 7, 1.2) + P('M8 4.5l2.5 5.5M8 10h2.5M8 15.5l2.5-5.5'),
    LRGBCombination: P('M3 4v12h4.5') + C(13, 6.6, 2.7) + C(10.8, 12.2, 2.7) + C(15.2, 12.2, 2.7),
    NarrowbandCombination: P('M5 3v5l4.2 6M10 3v11M15 3v5l-4.2 6') + C(10, 16, 1.6, F),
    NarrowbandRGB: C(7.5, 8, 4.5) + C(12.5, 8, 4.5) + C(10, 12.5, 4.5) + P('M10 2v4.5M7.8 4.2h4.4', 'stroke-width="1.6"'),
    NarrowbandPalette: P('M10 2.8a7.2 7.2 0 1 0 0 14.4c1.2 0 1.7-.9 1.2-1.8-.6-1.1.2-2.3 1.4-2.3h2.3a2.6 2.6 0 0 0 2.6-2.6C17.5 6 14.2 2.8 10 2.8z') + dot(6.5, 9) + dot(8.5, 5.8) + dot(12.2, 5.8) + dot(14.2, 8.8),
    ColorSaturation: P('M10 2.8c3 3.6 5.5 6.6 5.5 9.4a5.5 5.5 0 0 1-11 0c0-2.8 2.5-5.8 5.5-9.4z') + P('M10 17.7a5.5 5.5 0 0 0 5.5-5.5c0-.8-.2-1.6-.6-2.5H10z', F),
    ConvertToGrayscale: C(10, 10, 7) + P('M5.5 5.5l9 9M3.8 9l7.2 7.2M9 3.8l7.2 7.2', 'opacity=".55"'),
    ConvertToRGB: venn,
    // ---------- Hintergrund ----------
    AutomaticBackgroundExtractor: frame + faint('M3 8.5A8 8 0 0 0 8.5 3M3 13.5A13 13 0 0 0 13.5 3M7 17A14 14 0 0 1 17 7') + sp(13.5, 13.5, 2.6),
    BandingReduction: frame + P('M3 6.5h14M3 10h14M3 13.5h14', 'opacity=".45"') + P('M5 8.2h10', 'stroke-dasharray="2 2"') + P('M14.5 15.5l2-2'),
    DynamicBackgroundExtraction: frame + faint('M3 11A11 11 0 0 0 11 3') + R(5, 5, 2.2, 2.2, .4, F) + R(12.8, 5, 2.2, 2.2, .4, F) + R(5, 12.8, 2.2, 2.2, .4, F) + R(12.8, 12.8, 2.2, 2.2, .4, F) + R(8.9, 8.9, 2.2, 2.2, .4, F),
    GradientCorrection: frame + faint('M3 8.5A8 8 0 0 0 8.5 3M3 13.5A13 13 0 0 0 13.5 3') + P('M13.5 9v5.5M11.5 12.5l2 2 2-2'),
    Divide: P('M3.5 10h13') + dot(10, 5.5, 1.5) + dot(10, 14.5, 1.5),
    // ---------- Rauschreduzierung ----------
    MultiscaleLinearTransform: layers,
    TGVDenoise: P('M2.5 13.5l1.2-1.8 1.2 2.2 1.2-2.4 1.2 2 1.2-1.4V6.5h8.5') + faint('M2.5 17h15'),
    ACDNR: C(10, 10, 7) + P('M10 3a7 7 0 0 1 0 14z', F) + dot(6, 8, .8) + dot(7.6, 12.2, .8) + dot(5.4, 11.6, .8) + dot(7.8, 6, .8),
    ATrousWaveletTransform: P('M2 12.5c2 0 2.5 1.5 4 1.5S8 4.5 10 4.5s2.5 9.5 4 9.5 2-1.5 4-1.5') + faint('M2 16.5h16'),
    MultiscaleMedianTransform: R(8.5, 8.5, 3, 3, .5) + R(6, 6, 8, 8, 1) + R(3, 3, 14, 14),
    GREYCstoration: P('M2.5 6c3-2 5 2 7.5 0s4.5-2 7.5 0M2.5 10c3-2 5 2 7.5 0s4.5-2 7.5 0M2.5 14c3-2 5 2 7.5 0s4.5-2 7.5 0'),
    NoiseGenerator: dot(4, 5) + dot(8, 3.5) + dot(6.5, 8.5) + dot(3.5, 12) + dot(9.5, 11.5) + dot(6, 15.5) + dot(11, 6.5) + dot(10, 16) + P('M15 10v6M12 13h6'),
    SimplexNoise: P('M3.5 8.5c0-3.5 4-5.5 7.5-4.5s6.5 1.2 5.5 5.5-2 6.5-6 6.5-7-4-7-7.5z') + P('M7.5 9.5c-.2-1.8 1.6-3 3.4-2.4s2.8 1 2.3 2.8-1.4 2.6-3 2.4-2.5-1.2-2.7-2.8z') + dot(10.6, 9.8, .9),
    // ---------- Schärfen & Faltung ----------
    Deconvolution: C(10, 10, 7, 'stroke-dasharray="2.2 2"') + dot(10, 10, 2) + P('M10 4.5v2.3M10 15.5v-2.3M4.5 10h2.3M15.5 10h-2.3'),
    UnsharpMask: P('M2.5 14h4.5l1.2 1.6L10 5l1.8-1.6L13 5h4.5') + faint('M2.5 17.5h15'),
    Convolution: R(3, 3, 14, 14, 1) + P('M7.7 3v14M12.3 3v14M3 7.7h14M3 12.3h14') + `<rect x="7.7" y="7.7" width="4.6" height="4.6" ${F} opacity=".7"/>`,
    FourierTransform: faint('M10 2.5v15M2.5 10h15') + dot(10, 10, 1.8) + dot(6.5, 6.5) + dot(13.5, 13.5) + dot(13.5, 6.5, .8) + dot(6.5, 13.5, .8) + C(10, 10, 6),
    InverseFourierTransform: R(2.5, 2.5, 15, 15) + P('M4.5 10c1.4-4 2.8-4 4.2 0s2.8 4 4.2 0 2.8-4 3.6-1'),
    RestorationFilter: P('M3 4h14l-5.5 6.5V16l-3 1.5v-7z') + faint('M5.5 7h9'),
    LarsonSekanina: comet + P('M17 11a5 5 0 0 1-3.6 5.6') + P('M12.2 15.2l1.2 1.4-1.6.7'),
    // ---------- Sterne & Masken ----------
    StarMask: frame + sp(7.5, 7.5, 3) + sp(13, 12.5, 2.2) + sp(6.5, 13.5, 1.4),
    RangeSelection: P('M5 3.5v13M15 3.5v13') + P('M5 10h10M7.5 7.5L5 10l2.5 2.5M12.5 7.5L15 10l-2.5 2.5'),
    MorphologicalTransformation: P('M7.5 3h5v4.5H17v5h-4.5V17h-5v-4.5H3v-5h4.5z'),
    StarRemoval: spO(9, 9, 6) + P('M3 17L17 3'),
    StarRecombination: nebula + sp(14.5, 5, 3) + P('M3 4.5h4.5M5.25 2.25v4.5'),
    // ---------- Geometrie ----------
    DynamicCrop: P('M6 2.5V14h11.5M2.5 6H14v11.5'),
    Rotation: P('M16 10a6 6 0 1 1-1.8-4.3') + P('M16.5 3v3.4h-3.4') + dot(10, 10, 1.2),
    FastRotation: R(3, 8, 9, 9, 1) + P('M8.5 3.5h2.5a5 5 0 0 1 5 5V11') + P('M14 9l2 2 2-2'),
    Resample: R(2.5, 2.5, 15, 15) + R(2.5, 10.5, 7, 7, 1) + P('M9 11l6-6M11 5h4v4'),
    IntegerResample: frame + faint('M6.5 3v14M13.5 3v14M3 6.5h14M3 13.5h14') + P('M10 3v14M3 10h14'),
    Crop: R(2.5, 2.5, 15, 15) + R(6.5, 6.5, 7, 7, 1, 'stroke-dasharray="2 1.6"') + P('M2.5 10h2.5M15 10h2.5M10 2.5V5M10 15v2.5'),
    SplitCFA: R(2.5, 2.5, 6, 6, 1) + R(11.5, 2.5, 6, 6, 1) + R(2.5, 11.5, 6, 6, 1) + R(11.5, 11.5, 6, 6, 1) + `<rect x="2.5" y="2.5" width="6" height="6" rx="1" ${F} opacity=".55"/><rect x="11.5" y="11.5" width="6" height="6" rx="1" ${F} opacity=".55"/>`,
    MergeCFA: R(4, 4, 12, 12, 1) + P('M10 4v12M4 10h12') + `<rect x="4" y="4" width="6" height="6" ${F} opacity=".55"/><rect x="10" y="10" width="6" height="6" ${F} opacity=".55"/>` + P('M1.5 1.5l2 2M18.5 1.5l-2 2M1.5 18.5l2-2M18.5 18.5l-2-2'),
    GradientMergeMosaic: R(2.5, 3, 10, 8.5, 1.2) + R(7.5, 8.5, 10, 8.5, 1.2) + `<rect x="7.5" y="8.5" width="5" height="3" ${F} opacity=".55"/>`,
    // ---------- Vorverarbeitung ----------
    ImageCalibration: R(2.5, 4, 15, 12) + P('M5.5 10h3.5M11 10h3.5') + dot(12.75, 7.6, .9) + dot(12.75, 12.4, .9),
    CosmeticCorrection: frame + R(6, 6, 2.2, 2.2, .3, F) + R(12, 9, 2.2, 2.2, .3, F) + R(7.5, 12.5, 2.2, 2.2, .3, F) + P('M11 16l6-6', 'stroke-width="2.2" opacity=".55"'),
    Debayer: R(3, 3, 14, 14, 1) + checker(3, 3, 3.5, 4),
    SubframeSelector: stack + front + P('M4.8 12.8l1.8 1.8 3-3.4'),
    StarAlignment: P('M4 14.5l4.5-9 7.5 7z') + dot(4, 14.5, 1.4) + dot(8.5, 5.5, 1.4) + dot(16, 12.5, 1.4) + dash('M5.8 16.5l4.5-9 6 5.4'),
    ImageIntegration: stack + front + P('M7 10.5v4.5M4.7 12.7H9.3'),
    BatchPreprocessing: P('M3 5h9M3 10h9M3 15h5') + P('M12 11.5l5.5 3-5.5 3z', F),
    DynamicAlignment: C(5.5, 6, 2.6) + C(14.5, 14, 2.6) + dot(5.5, 6, .8) + dot(14.5, 14, .8) + dash('M7.6 7.8l4.8 4.4'),
    DefectMap: frame + P('M8 3v14', 'stroke-width="2.2" opacity=".55"') + R(12, 6, 2, 2, .3, F) + R(12.5, 12, 2, 2, .3, F),
    Superbias: frame + faint('M6.5 3v14M10 3v14M13.5 3v14') + sp(13, 7.5, 2.6),
    LocalNormalization: frame + P('M10 3v14M3 10h14') + P('M5 6h3M5 7.8h3M12 6h3M12 7.8h3M5 12.2h3M5 14h3M12 12.2h3M12 14h3', 'opacity=".7"'),
    DrizzleIntegration: frame + faint('M7.7 3v14M12.3 3v14M3 7.7h14M3 12.3h14') + R(4.6, 4.2, 2, 2, .3, F) + R(9.4, 9.6, 2, 2, .3, F) + R(13.6, 5, 2, 2, .3, F) + R(5.2, 13.8, 2, 2, .3, F) + R(13.8, 13.4, 2, 2, .3, F),
    FastIntegration: stack + P('M8 7.5L4.5 13h3l-1 4.5 4-6h-3z'),
    CometAlignment: comet + C(13.5, 6.5, 4.6, 'opacity=".55"') + P('M13.5 .8v1.6M13.5 10.6v1.6M19.2 6.5h-1.6'),
    // ---------- Planeten (Video) ----------
    PlanetaryStacking: saturn + faint('M5 17.5h10'),
    PlanetaryExport: P('M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4') + C(10, 10, 3.6),
    PlanetaryWavelets: jupiter + P('M3 17.5c1.2-1.6 2.3-1.6 3.5 0s2.3 1.6 3.5 0 2.3-1.6 3.5 0 2.3 1.6 3.5 0'),
    RGBAlign: C(8, 10, 5, 'stroke-dasharray="2 1.6"') + C(12, 10, 5, 'stroke-dasharray="2 1.6"') + C(10, 10, 5) + P('M3 17.5h3M17 17.5h-3', 'opacity=".55"'),
    // ---------- Retusche & Beschriftung ----------
    Annotation: P('M3 4h8M7 4v9') + P('M12 9.5l5 6') + P('M17 11.6v3.9h-3.9'),
    CloneStamp: P('M7.5 11.5V9a2.5 2.5 0 0 1-1.5-2.3 4 4 0 0 1 8 0A2.5 2.5 0 0 1 12.5 9v2.5') + R(3.5, 11.5, 13, 3.5, 1) + P('M5 17.5h10'),
    // ---------- PixelMath ----------
    PixelMath: P('M12.5 3c-2 0-2.7 1-3.1 3L7.7 15c-.4 2-1.1 2.5-2.9 2.5M5.8 8h6') + P('M12 11l4.5 5.5M16.5 11L12 16.5'),
    // ---------- Analyse ----------
    Statistics: axes + P('M6.5 17v-5M10 17V6M13.5 17V9.5') + dash('M3 10.5h14'),
    DynamicPSF: P('M2.5 16c3 0 4.5-11 7.5-11s4.5 11 7.5 11') + faint('M2.5 17.5h15') + dash('M10 2.5v13'),
    PSFField: frame + dot(6, 6, 1.1) + dot(10, 6, 1.1) + dot(14, 6, 1.1) + dot(6, 10, 1.1) + dot(10, 10, 1.1) + dot(14, 10, 1.1) + dot(6, 14, 1.1) + dot(10, 14, 1.1) + dot(14, 14, 1.1),
    // ---------- Bildverwaltung ----------
    NewImage: P('M5 2.5h6.5l4 4v11H5z') + P('M11.5 2.5v4h4') + P('M10.25 9.5v5M7.75 12h5'),
    NoOperation: C(10, 10, 6.5, 'stroke-dasharray="2.4 2.2"'),
    ImageIdentifier: P('M3 4.5V10l7.5 7.5 7-7L10 3H4.5A1.5 1.5 0 0 0 3 4.5z') + dot(7, 7, 1.3),
    FITSHeader: R(3, 2.5, 14, 15) + P('M6 6.5h3M11 6.5h3M6 10h3M11 10h3M6 13.5h3M11 13.5h2', 'opacity=".8"'),
    // ---------- KI (eigene Netze) ----------
    Lenis: dot(3.5, 13.5, .9) + dot(5.5, 10.5, .9) + dot(4, 8, .9) + dot(6.5, 15, .9) + P('M8 15.5c2-5 4.5-7 9.5-7.5') + sp(13.5, 4.5, 3),
    Caelum: nebula + spO(14.5, 4.5, 2.8) + P('M11.5 7.5l6-6'),
    StarReduction: spO(6.5, 7.5, 4.5) + P('M10.5 11.5l3 3M13.5 11.9v2.6h-2.6') + sp(15, 15, 2.3),
    Acies: C(10, 10, 6.5) + P('M10 1.8v3M10 15.2v3M1.8 10h3M15.2 10h3') + dot(10, 10, 1.6) + sp(16, 4, 2.4),
    KILabor: P('M7.5 2.5h5M8.5 2.5v5L4 15.5a1.5 1.5 0 0 0 1.3 2.2h9.4a1.5 1.5 0 0 0 1.3-2.2L11.5 7.5v-5') + P('M6 12.5h8') + sp(10, 15, 1.5)
  };
})();
// Kategorie-Symbole (Fallback für neue Prozesse ohne eigenes Symbol)
const PROC_CAT_ICO = { preproc: 'ImageIntegration', planetary: 'PlanetaryStacking', background: 'AutomaticBackgroundExtractor', color: 'ConvertToRGB',
  intensity: 'CurvesTransformation', noise: 'MultiscaleLinearTransform', sharpen: 'Deconvolution', mask: 'StarMask', geometry: 'DynamicCrop',
  paint: 'Annotation', pixelmath: 'PixelMath', analysis: 'Statistics', misc: 'NewImage', ai: 'KILabor' };
function procIcoBody(id) {
  if (id === 'ProcessContainer') return '<rect x="2.5" y="3" width="15" height="14" rx="2"/><path d="M6 7.5h8M6 10.5h8M6 13.5h5"/>';
  if (PROC_ICO[id]) return PROC_ICO[id];
  const d = typeof PROCS !== 'undefined' && PROCS[id];
  return (d && PROC_ICO[PROC_CAT_ICO[d.cat]]) || '<circle cx="10" cy="10" r="6.5"/>';
}
const procIco = (id, size = 18) => `<svg class="ico proc-ico" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${procIcoBody(id)}</svg>`;
