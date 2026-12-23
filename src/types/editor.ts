export type FontSource = 'github' | 'google' | 'custom';

export interface FontItem {
  id: string;
  name: string;
  family: string;
  path: string;
  url: string;
  source: FontSource;
  script?: 'myanmar' | 'english';
  category?: 'sans' | 'serif' | 'display' | 'handwriting' | 'mono' | 'classic';
  weights?: string[];
}

export type BackgroundMode = 'image' | 'solid' | 'gradient' | 'transparent';

export type AspectRatioPreset = '1:1' | '4:5' | '9:16' | '16:9' | 'custom';

export type GradientType = 'linear' | 'radial';

export interface GradientConfig {
  type: GradientType;
  angle: number;
  stops: [string, string];
}

export interface BackgroundConfig {
  mode: BackgroundMode;
  imageUrl: string | null;
  imageName: string | null;
  imageNaturalWidth: number | null;
  imageNaturalHeight: number | null;
  imageFit: 'cover' | 'contain';
  solidColor: string;
  gradient: GradientConfig;
  aspectRatio: AspectRatioPreset;
  canvasWidth: number;
  canvasHeight: number;
}

export type TextBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'soft-light'
  | 'hard-light'
  | 'difference';

export interface TextLayer {
  id: string;
  name: string;
  text: string;
  x: number;
  y: number;
  width: number;
  rotation: number;
  fontId: string;
  englishFontId?: string | null;
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  textAlign: 'left' | 'center' | 'right';
  lineHeight: number;
  letterSpacing: number;
  wordSpacing: number;
  fillType: 'solid' | 'gradient';
  color: string;
  gradientColors: [string, string];
  gradientAngle: number;
  opacity: number;
  blendMode: TextBlendMode;
  curveEnabled: boolean;
  curveAmount: number;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  extrudeEnabled: boolean;
  extrudeDepth: number;
  extrudeAngle: number;
  extrudeColor: string;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowOpacity: number;
  boxEnabled: boolean;
  boxColor: string;
  boxOpacity: number;
  boxPaddingX: number;
  boxPaddingY: number;
  boxRadius: number;
  boxBorderEnabled: boolean;
  boxBorderColor: string;
  boxBorderWidth: number;
  boxShadowEnabled: boolean;
  boxShadowColor: string;
  boxShadowOffsetX: number;
  boxShadowOffsetY: number;
  visible: boolean;
  locked: boolean;
}

export type BorderStyle = 'single' | 'double' | 'corners';

export interface BorderConfig {
  enabled: boolean;
  style: BorderStyle;
  color: string;
  opacity: number;
  thickness: number;
  inset: number;
  radius: number;
}

export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type WatermarkStyle = 'plain' | 'badge' | 'seal';
export type WatermarkMode = 'text' | 'image';

export interface WatermarkConfig {
  enabled: boolean;
  mode: WatermarkMode;
  text: string;
  imageUrl: string | null;
  imageName: string | null;
  imageNaturalWidth: number | null;
  imageNaturalHeight: number | null;
  imageSize: number;
  position: WatermarkPosition;
  style: WatermarkStyle;
  fontId: string;
  fontSize: number;
  color: string;
  opacity: number;
  margin: number;
}

export type DecorativeShapeKind =
  | 'quote-open'
  | 'quote-close'
  | 'guillemet-open'
  | 'guillemet-close'
  | 'burmese-poudma'
  | 'kanote-divider'
  | 'pill'
  | 'rounded-rect'
  | 'square-block'
  | 'arch'
  | 'circle'
  | 'diamond'
  | 'starburst'
  | 'speech-bubble'
  | 'thought-bubble'
  | 'comic-burst'
  | 'accent-line'
  | 'bracket';

export interface DecorativeLayer {
  id: string;
  name: string;
  kind: DecorativeShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  placement: 'behind' | 'front';
  cornerRadius: number;
  flipX: boolean;
  flipY: boolean;
  fillEnabled: boolean;
  fillType: 'solid' | 'gradient';
  color: string;
  gradientColors: [string, string];
  gradientAngle: number;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
  blendMode: TextBlendMode;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowOpacity: number;
  visible: boolean;
  locked: boolean;
}

export interface SelectionItemRef {
  kind: 'text' | 'shape';
  id: string;
}

export type DistributeAction = 'space-h' | 'space-v' | 'center-h' | 'center-v';

export interface EditorState {
  background: BackgroundConfig;
  layers: TextLayer[];
  selectedLayerId: string | null;
  decorations: DecorativeLayer[];
  selectedDecorationId: string | null;
  selectedItems: SelectionItemRef[];
  border: BorderConfig;
  watermark: WatermarkConfig;
}

export type GridPreset = 'thirds' | '4x4' | '8x8' | 'custom';

export interface GridConfig {
  enabled: boolean;
  preset: GridPreset;
  columns: number;
  rows: number;
  showSafeMargin: boolean;
  safeMarginPercent: number;
  showCenterCrosshair: boolean;
  snapToGrid: boolean;
  snapToLayers: boolean;
  color: string;
  opacity: number;
}

export type LayerAlignAction =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'middle-v'
  | 'bottom';

export interface LayerBounds {
  width: number;
  height: number;
}

export interface TypographyPreset {
  id: string;
  name: string;
  subtitle: string;
  sampleText: string;
  fontId: string;
  style: Partial<Omit<TextLayer, 'id' | 'name' | 'text' | 'x' | 'y' | 'width' | 'rotation' | 'visible' | 'locked'>>;
}

export type ExportFormat = 'png' | 'jpeg' | 'gif';
export type ExportScale = '1x' | '2x' | 'original';

export interface ExportOptions {
  format: ExportFormat;
  scale: ExportScale;
  jpegQuality: number;
  gifMaxSize?: number;
}
