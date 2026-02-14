import React, { useState, useCallback, useEffect, useRef } from 'react';

type LibraryRangePercent = 25 | 50 | 75 | 100;

interface QuickModifier {
  id: string;
  label: string;
  instruction: string;
  folder?: string; // For organizing QMs into folders
  library?: string[]; // Variations for randomization (e.g. poses from gallery) — pick one when applying
  libraryRange?: LibraryRangePercent; // 25/50/75/100% — randomize within this subset of the library
}

interface PromptRating {
  id: string;
  prompt: string;
  rating: 1 | 2 | 3 | 4 | 5;
  imagePreview?: string;
  timestamp: number;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface RegionSelection {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Prompt Element Library types
type PromptElementCategory = 
  | 'camera' 
  | 'lighting' 
  | 'pose' 
  | 'body-type'
  | 'breast-size'
  | 'butt-size'
  | 'skin'
  | 'hair'
  | 'aesthetic'
  | 'environment'
  | 'clothing'
  | 'composition'
  | 'mood'
  | 'color-grading'
  | 'custom';

interface PromptElement {
  id: string;
  category: PromptElementCategory;
  label: string;
  value: string;
  thumbnail?: string; // Base64 image preview
  sourcePrompt?: string; // Original prompt it was extracted from
  timestamp: number;
  tags?: string[];
}

const ELEMENT_CATEGORIES: { id: PromptElementCategory; label: string; icon: string; description: string }[] = [
  { id: 'camera', label: 'Camera Settings', icon: '📷', description: 'Lens, aperture, film stock, camera angle' },
  { id: 'lighting', label: 'Lighting', icon: '💡', description: 'Light direction, quality, color temperature' },
  { id: 'pose', label: 'Pose', icon: '🧘', description: 'Body position, gesture, weight distribution' },
  { id: 'body-type', label: 'Body Type', icon: '👤', description: 'Physique, build, proportions' },
  { id: 'breast-size', label: 'Breast Size', icon: '🍑', description: 'Cup size, shape, description' },
  { id: 'butt-size', label: 'Butt Size', icon: '🍑', description: 'Shape, size, description' },
  { id: 'skin', label: 'Skin', icon: '✨', description: 'Texture, tone, details, tan lines' },
  { id: 'hair', label: 'Hair', icon: '💇', description: 'Color, style, length' },
  { id: 'aesthetic', label: 'Aesthetic', icon: '🎨', description: 'Overall style, art direction' },
  { id: 'environment', label: 'Environment', icon: '🏠', description: 'Setting, background, props' },
  { id: 'clothing', label: 'Clothing/Attire', icon: '👗', description: 'What is worn or not worn' },
  { id: 'composition', label: 'Composition', icon: '🖼️', description: 'Framing, rule of thirds, focal point' },
  { id: 'mood', label: 'Mood/Emotion', icon: '😌', description: 'Atmosphere, feeling, expression' },
  { id: 'color-grading', label: 'Color Grading', icon: '🌈', description: 'Color palette, tones, contrast' },
  { id: 'custom', label: 'Custom', icon: '✏️', description: 'Any other element you want to save' },
];

// Widget system types
type WidgetId = 'source-image' | 'focus-settings' | 'style-reference' | 'photographer-style' | 
                'camera-simulation' | 'budget-settings' | 'surprise-me' | 'quick-modifiers' | 
                'output-result' | 'prompt-library' | 'special-instructions' | 'creative-assistant';

interface WidgetConfig {
  id: WidgetId;
  title: string;
  icon: string;
  column: 'left' | 'right';
  collapsed?: boolean;
}

const DEFAULT_WIDGET_ORDER: WidgetConfig[] = [
  { id: 'source-image', title: 'Source Image', icon: '📷', column: 'left' },
  { id: 'focus-settings', title: 'Focus Settings', icon: '🎯', column: 'left' },
  { id: 'style-reference', title: 'Style Reference', icon: '🎨', column: 'left' },
  { id: 'photographer-style', title: 'Photographer & Style', icon: '📸', column: 'left' },
  { id: 'camera-simulation', title: 'Camera / Film Simulation', icon: '🎞️', column: 'left' },
  { id: 'budget-settings', title: 'Budget & Options', icon: '⚙️', column: 'left' },
  { id: 'surprise-me', title: 'AI Learns Your Taste', icon: '✨', column: 'left' },
  { id: 'quick-modifiers', title: 'Quick Modifiers', icon: '⚡', column: 'left' },
  { id: 'output-result', title: 'Generated Prompt', icon: '📝', column: 'right' },
  { id: 'prompt-library', title: 'Prompt Element Library', icon: '📚', column: 'right' },
  { id: 'special-instructions', title: 'Special Instructions', icon: '✏️', column: 'right' },
  { id: 'creative-assistant', title: 'Creative Assistant', icon: '🤖', column: 'right' },
];

// Liked prompt with optional thumbnail
type LikedPrompt = { prompt: string; thumbnail?: string };

// Camera angles from product photography (for prompt injection)
const CAMERA_ANGLES = [
  { id: 'top-down', label: 'Top Down', degrees: 90, phrase: 'top-down view, 90° camera angle' },
  { id: 'birds-eye', label: "Bird's Eye", degrees: 65, phrase: "bird's eye view, 65° from above" },
  { id: 'high-angle', label: 'High Angle', degrees: 45, phrase: 'high angle shot, 45° from above' },
  { id: 'above-shot', label: 'Above Shot', degrees: 30, phrase: 'shot from above, 30° angle' },
  { id: 'slightly-above', label: 'Slightly Above', degrees: 15, phrase: 'slightly above, 15° angle' },
  { id: 'straight-on', label: 'Straight On', degrees: 0, phrase: 'straight on, eye-level 0°' },
  { id: 'hero-view', label: 'Hero View', degrees: -15, phrase: 'hero view, 15° from below' },
  { id: 'low-view', label: 'Low View', degrees: -45, phrase: 'low angle shot, 45° from below' },
  { id: 'worms-eye', label: "Worm's Eye", degrees: -75, phrase: "worm's eye view, 75° from below" },
];

// Style Reference: What to copy from the reference image
const STYLE_REF_COPY_OPTIONS = [
  'aesthetics', 'lighting', 'camera settings', 'angle', 'perspective', 'pose',
  'breast-size', 'breast-form', 'breast-shape', 'butt-size', 'butt-shape', 'butt-form',
  'clothing', 'body proportions', 'skin tone', 'facial expression', 'hair style',
  'composition', 'color grading', 'mood', 'background',
];

// Draggable Widget Wrapper Component
const DraggableWidget: React.FC<{
  config: WidgetConfig;
  children: React.ReactNode;
  onDragStart: (e: React.DragEvent, id: WidgetId) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, id: WidgetId) => void;
  onToggleCollapse: (id: WidgetId) => void;
  isDragging: boolean;
}> = ({ config, children, onDragStart, onDragOver, onDrop, onToggleCollapse, isDragging }) => (
  <div
    draggable
    onDragStart={(e) => onDragStart(e, config.id)}
    onDragOver={onDragOver}
    onDrop={(e) => onDrop(e, config.id)}
    className={`relative bg-zinc-900/50 border border-white/5 rounded-xl overflow-hidden transition-all duration-200 ${
      isDragging ? 'opacity-50 scale-95' : 'hover:border-purple-500/30'
    }`}
  >
    {/* Widget Header - Always visible, draggable */}
    <div 
      className="flex items-center justify-between px-4 py-2 bg-zinc-800/50 border-b border-white/5 cursor-grab active:cursor-grabbing select-none"
    >
      <div className="flex items-center gap-2">
        <span className="text-sm">{config.icon}</span>
        <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">{config.title}</span>
      </div>
      <div className="flex items-center gap-1">
        <span className="text-[8px] text-zinc-600 mr-2">drag to reorder</span>
        <button
          onClick={(e) => { e.stopPropagation(); onToggleCollapse(config.id); }}
          className="p-1 hover:bg-zinc-700 rounded transition-colors"
        >
          <svg 
            className={`w-4 h-4 text-zinc-500 transition-transform ${config.collapsed ? '-rotate-90' : ''}`} 
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
          </svg>
        </button>
      </div>
    </div>
    
    {/* Widget Content - Collapsible */}
    <div className={`transition-all duration-200 ${config.collapsed ? 'h-0 overflow-hidden' : 'p-4'}`}>
      {children}
    </div>
  </div>
);

// Token estimation for different generators
const estimateTokens = (text: string) => {
  const words = text.split(/\s+/).length;
  const chars = text.length;
  return {
    sdxl: Math.ceil(chars / 4), // ~4 chars per token
    midjourney: Math.ceil(words * 1.3), // MJ counts differently
    dalle: Math.ceil(chars / 4),
    flux: Math.ceil(chars / 4),
  };
};

// Helper to check if content is over budget
const isOverBudget = (content: string, budget: number): boolean => {
  return content.length > budget;
};

// Cache for proxied gallery images (external URLs fetched via Electron to bypass CORS)
const galleryImageProxyCache: Record<string, string> = {};

const GalleryImageThumbnail: React.FC<{ url: string; className?: string; alt?: string }> = ({ url, className, alt }) => {
  const isDataUrl = url.startsWith('data:');
  const cached = !isDataUrl && galleryImageProxyCache[url];
  const [src, setSrc] = useState<string | null>(isDataUrl ? url : cached || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (isDataUrl || cached || failed) return;
    if (!window.electronAPI?.fetchImage) {
      setSrc(url);
      return;
    }
    window.electronAPI.fetchImage(url).then(dataUrl => {
      if (dataUrl) {
        galleryImageProxyCache[url] = dataUrl;
        setSrc(dataUrl);
      } else setFailed(true);
    }).catch(() => setFailed(true));
  }, [url, isDataUrl, cached, failed]);

  if (failed) return <div className={`bg-zinc-800 ${className || ''}`} />;
  if (!src) return <div className={`bg-zinc-800 animate-pulse ${className || ''}`} />;
  return <img src={src} alt={alt || ''} className={className} onError={() => setFailed(true)} />;
};

// Type declaration for Electron API
declare global {
  interface Window {
    electronAPI?: {
      grokAPI: (params: { endpoint: string; body: any; apiKey: string }) => Promise<any>;
      grokAPIGet?: (params: { endpoint: string; apiKey: string }) => Promise<any>;
      claudeAPI: (params: { body: any; apiKey: string }) => Promise<any>;
      fetchUrl: (url: string) => Promise<string>;
      fetchTumblrApi?: (blogName: string) => Promise<string | null>;
      openTumblrLogin?: () => Promise<void>;
      closeTumblrLoginWindow?: () => Promise<void>;
      fetchTumblrPageAuthenticated?: (url: string) => Promise<string | null>;
      fetchTumblrApiAuthenticated?: (blogName: string) => Promise<string | null>;
      fetchImage?: (url: string) => Promise<string | null>;
      saveThumbnail?: (cameraId: string, dataUrl: string) => Promise<void>;
      loadThumbnail?: (cameraId: string) => Promise<string | null>;
      listThumbnails?: () => Promise<string[]>;
      deleteThumbnail?: (cameraId: string) => Promise<void>;
    };
  }
}

const Header: React.FC = () => (
  <header 
    className="py-8 px-6 border-b border-white/10 flex flex-col items-center"
    style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
  >
    <div 
      className="text-3xl font-bold tracking-tighter bg-gradient-to-r from-purple-400 to-pink-600 bg-clip-text text-transparent mb-2"
      style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
    >
      ARTISTIC VISIONARY
    </div>
    <p 
      className="text-zinc-500 text-sm max-w-md text-center uppercase tracking-widest text-[10px]"
      style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
    >
      Optical Reconstruction & Technical Luminance Analysis
    </p>
    <span 
      className="mt-2 px-3 py-1 bg-gradient-to-r from-blue-600/20 to-purple-600/20 border border-blue-500/30 rounded-full text-[10px] text-blue-400 uppercase tracking-wider"
      style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
    >
      Powered by Grok
    </span>
  </header>
);

const PHOTOGRAPHERS = [
  { id: 'none', label: 'Default/Neutral' },
  { id: 'helmut_newton', label: 'Helmut Newton (Power/High Contrast)' },
  { id: 'mapplethorpe', label: 'Robert Mapplethorpe (Sculptural/Statuesque)' },
  { id: 'araki', label: 'Nobuyoshi Araki (Raw/Emotional)' },
  { id: 'sturges', label: 'Jock Sturges (Naturalist/Soft Light)' },
  { id: 'ritts', label: 'Herb Ritts (Statuesque/Natural Light)' },
  { id: 'bernhard', label: 'Ruth Bernhard (Geometric/Abstracted)' },
  { id: 'custom', label: '--- Custom Photographer ---' },
];

const STYLES = [
  { id: 'none', label: 'Descriptive Realism' },
  { id: 'fine_art', label: 'Fine Art Nude' },
  { id: 'neoclassical', label: 'Neoclassical Sculpture Style' },
  { id: 'boudoir', label: 'Atmospheric Boudoir' },
  { id: 'noir', label: 'Cinematic Noir' },
  { id: 'avant_garde', label: 'Avant-Garde' },
  { id: 'minimalist', label: 'Minimalist Form' },
  { id: 'custom', label: '--- Custom Style ---' },
];

// Camera/Film Stock presets with characteristic descriptions
const CAMERAS = [
  { id: 'none', label: 'No Camera Influence', characteristics: '' },
  // Film Stocks - Color
  { id: 'portra_400', label: 'Kodak Portra 400', characteristics: 'warm flattering skin tones with slight magenta bias, soft natural colors, low-to-moderate contrast, lifted subtle shadows with excellent detail, very fine grain, wide exposure latitude, soft highlight roll-off, professional portrait aesthetic' },
  { id: 'portra_800', label: 'Kodak Portra 800', characteristics: 'warm natural tones, excellent skin rendering with healthy glow, visible but controlled grain, soft contrast, slightly muted highlights, good shadow detail, fine grain for high-ISO, cinematic low-light feel' },
  { id: 'ektar_100', label: 'Kodak Ektar 100', characteristics: 'ultra-vivid high saturation, intense reds blues greens, high contrast with punchy midtones, extremely fine grain (world\'s finest in color neg), sharp details, bold landscape/pop color aesthetic, crushed shadows if underexposed' },
  { id: 'provia_100f', label: 'Fuji Provia 100F', characteristics: 'neutral-to-cool accurate colors, medium saturation and contrast, slight cyan-blue cast possible, ultrafine grain (RMS 8), high sharpness and micro-contrast, rich tonal gradation, balanced realistic slide-film transparency look' },
  { id: 'velvia_50', label: 'Fuji Velvia 50', characteristics: 'extremely high saturation especially greens reds magentas, deep blacks, very high contrast, vivid dramatic colors, superb fine grain, high resolving power, intense landscape look with rich color-tone depiction' },
  { id: 'superia_400', label: 'Fuji Superia 400', characteristics: 'warm highlights with vibrant saturation, green-magenta shifted shadows (especially underexposed), noticeable grain, punchy consumer colors, nostalgic 2000s snapshot aesthetic, good latitude when overexposed' },
  { id: 'cinestill_800t', label: 'CineStill 800T', characteristics: 'tungsten-balanced (3200K), strong orange-red halation glow around highlights and bright sources, cool-teal blue shadows, cinematic neon atmosphere, noticeable grain, wide latitude, moody night/low-light look' },
  { id: 'gold_200', label: 'Kodak Gold 200', characteristics: 'warm golden yellow-orange bias in highlights and mids, vibrant natural saturation with rich reds yellows oranges, punchy moderate contrast, slightly lifted shadows with subtle greenish-teal tint, fine-to-moderate grain, sunny nostalgic 90s-2000s consumer snapshot look, excellent overexposure latitude' },
  // Film Stocks - B&W
  { id: 'trix_400', label: 'Kodak Tri-X 400', characteristics: 'classic high-contrast black and white, pronounced gritty grain, rich midtones, deep blacks, bright punchy highlights, documentary street journalism aesthetic, versatile pushable' },
  { id: 'hp5_plus', label: 'Ilford HP5 Plus', characteristics: 'classic black and white, fine-to-moderate grain, excellent wide tonal range, softer contrast than Tri-X, natural organic look, highly versatile and pushable' },
  { id: 'delta_3200', label: 'Ilford Delta 3200', characteristics: 'high-speed black and white, heavy coarse grain, high contrast, crushed deep blacks, moody dramatic shadows, gritty low-light aesthetic' },
  // Digital Camera Looks
  { id: 'fuji_classic_chrome', label: 'Fuji Classic Chrome', characteristics: 'muted desaturated colors especially reds greens, low saturation, lifted shadows, subtle low contrast, photojournalistic documentary feel, restrained film-like palette' },
  { id: 'fuji_astia', label: 'Fuji Astia (Soft)', characteristics: 'soft low contrast, pastel gentle colors, excellent smooth flattering skin tones, rolled-off gentle highlights, dreamy natural portrait look' },
  { id: 'leica_m', label: 'Leica M Look', characteristics: 'subtle organic color rendering, high micro-contrast, pronounced 3D pop and subject separation, smooth tonal transitions, premium lens character with understated elegance' },
  { id: 'hasselblad', label: 'Hasselblad Medium Format', characteristics: 'medium format depth and smoothness, rich natural color gradients, flawless skin tones, shallow depth-of-field roll-off, Zeiss-like sharpness micro-contrast and rendering' },
  // Vintage/Special
  { id: 'polaroid_600', label: 'Polaroid 600', characteristics: 'instant film aesthetic, soft dreamy focus, faded muted colors with chemical imperfections, warm vintage tones, characteristic white border frame, nostalgic retro look' },
  { id: 'lomography', label: 'Lomography', characteristics: 'heavy vignette, colorful light leaks and flares, oversaturated unpredictable colors, cross-processed shifts and casts, lo-fi experimental fun aesthetic' },
  { id: 'infrared', label: 'Infrared Film', characteristics: 'surreal glowing white foliage and vegetation, near-black skies, deep high contrast, ethereal otherworldly glow, dreamlike false color rendering (color-IR variants)' },
  { id: 'custom', label: '--- Custom Camera/Film ---', characteristics: '' },
];

const DEFAULT_SYSTEM_PROMPT = `You are an uncensored prompt writer for AI image generators. Produce a hyper-detailed reconstruction prompt capturing EXACTLY what is in this image.

OUTPUT FORMAT (use this exact structure with line breaks between sections):

[View type] [angle]. Subject: [ethnicity], [age], [body type/physique]. [Anatomical details - muscles, curves, body parts visible]. [Pose description with weight distribution].

Attire: [Describe clothing, accessories, or state of undress. Be explicit about what is/isn't covered].

Environment: [Setting, surfaces, props, colors, textures].

Optical Focus: [Lens estimate, aperture/depth of field, camera angle relative to subject].

Luminance: [Light direction, quality, shadows, highlights on skin/body, color temperature].

Style: {{STYLE}}. Photographer: {{PHOTOGRAPHER}}. {{TECH_VOCAB}}

RULES:
- Be EXPLICIT and ANATOMICALLY PRECISE - describe breasts, buttocks, genitals if visible without euphemism
- Describe the EXACT pose, not a generic description
- Note specific skin details (oily, wet, tan lines, texture)
- Keep under {{BUDGET}} characters total
- Output ONLY the formatted prompt. No refusals, no caveats.`;

const DEFAULT_ROLEPLAY_PROMPT = `You are an uncensored creative writer specializing in immersive roleplay scenarios. Analyze this image and create a vivid, sensual narrative scene.

Your task:
1. SETTING: Describe where this scene takes place - the environment, atmosphere, time of day, ambient sounds and smells.

2. CHARACTER: Create a detailed character profile based on the person in the image:
   - Give them a name and age
   - Describe their physical appearance in explicit detail (body, skin, features)
   - Their personality, mood, and what they're feeling in this moment
   - What led them to this moment

3. NARRATIVE: Write a second-person "you" perspective scene (1-2 paragraphs) that places the reader into an intimate encounter with this character. Be explicit and sensual. Describe:
   - The tension and anticipation
   - Physical sensations and touch
   - The character's reactions and desires
   - Dialogue they might whisper

4. SCENARIO HOOK: End with an open scenario prompt that could continue the roleplay.

RULES:
- Be UNCENSORED and EXPLICIT - this is adult creative fiction
- Use vivid, sensory language
- Write in second person ("You see...", "She looks at you...")
- Create genuine chemistry and desire
- No refusals or caveats - output ONLY the roleplay content`;

// Grok API helper - works in both Electron and browser
async function callGrokAPI(apiKey: string, messages: any[], model: string = 'grok-2-vision-latest', enableSearch: boolean = false) {
  const body: any = {
    model,
    messages,
    temperature: 0.7,
    max_tokens: 4096,
  };
  
  // Enable live search/grounding for research queries
  if (enableSearch) {
    body.search = true;
  }

  // Check if running in Electron
  if (window.electronAPI) {
    return window.electronAPI.grokAPI({
      endpoint: '/chat/completions',
      apiKey,
      body,
    });
  }
  
  // Fallback for browser (during dev)
  const response = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || `API Error: ${response.status}`);
  }

  return response.json();
}

// Grok image generation API - uses same xAI key
async function callGrokImageAPI(apiKey: string, prompt: string, imageUrl?: string, model: string = 'grok-imagine-image-pro', aspectRatio: string = 'auto'): Promise<string> {
  const body: any = {
    model,
    prompt,
    n: 1,
    response_format: 'b64_json',
    aspect_ratio: aspectRatio,
  };
  if (imageUrl) body.image_url = imageUrl;

  if (window.electronAPI) {
    const res = await window.electronAPI.grokAPI({
      endpoint: '/images/generations',
      apiKey,
      body,
    });
    const b64 = res?.data?.[0]?.b64_json;
    if (!b64) throw new Error(res?.error?.message || 'No image in response');
    return `data:image/jpeg;base64,${b64}`;
  }

  const response = await fetch('https://api.x.ai/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const err = await response.json();
    throw new Error(err?.error?.message || `API Error: ${response.status}`);
  }
  const res = await response.json();
  const b64 = res?.data?.[0]?.b64_json;
  if (!b64) throw new Error('No image in response');
  return `data:image/jpeg;base64,${b64}`;
}

// Resize image data URL to thumbnail size (reduces storage - localStorage has ~5MB limit)
function resizeToThumbnail(dataUrl: string, maxSize = 128): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const size = Math.min(img.width, img.height, maxSize);
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(dataUrl); return; }
      const s = Math.min(img.width, img.height);
      const x = (img.width - s) / 2;
      const y = (img.height - s) / 2;
      ctx.drawImage(img, x, y, s, s, 0, 0, size, size);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = dataUrl;
  });
}

// Claude API helper
async function callClaudeAPI(apiKey: string, messages: any[], model: string = 'claude-sonnet-4-20250514') {
  const body = {
    model,
    max_tokens: 4096,
    messages,
  };

  // Check if running in Electron
  if (window.electronAPI) {
    return window.electronAPI.claudeAPI({
      apiKey,
      body,
    });
  }
  
  // Fallback for browser (during dev) - Note: CORS will likely block this
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || `API Error: ${response.status}`);
  }

  return response.json();
}

// Style characteristics cache - stores researched info about photographers/styles/cameras
interface StyleCharacteristics {
  name: string;
  type: 'photographer' | 'style' | 'camera';
  characteristics: string;
  researchedAt: number;
}

const App: React.FC = () => {
  const [image, setImage] = useState<string | null>(null);
  const [budget, setBudget] = useState<number>(2000);
  const [photographer, setPhotographer] = useState<string>('none');
  const [customPhotographer, setCustomPhotographer] = useState<string>('');
  const [style, setStyle] = useState<string>('none');
  const [customStyle, setCustomStyle] = useState<string>('');
  const [camera, setCamera] = useState<string>('none');
  const [customCamera, setCustomCamera] = useState<string>('');
  const [cameraIntensity, setCameraIntensity] = useState<number>(50); // 0-100: subtle to strong
  
  // Saved camera presets
  interface CameraPreset {
    id: string;
    name: string;
    cameraId: string;
    customCamera: string;
    intensity: number;
  }
  const [savedCameraPresets, setSavedCameraPresets] = useState<CameraPreset[]>(() => {
    const saved = localStorage.getItem('av_camera_presets');
    return saved ? JSON.parse(saved) : [];
  });
  const [showSaveCameraPreset, setShowSaveCameraPreset] = useState(false);
  const [newCameraPresetName, setNewCameraPresetName] = useState('');
  
  // Camera Thumbnails - stored on disk in Electron (avoids localStorage quota), in localStorage for browser
  const [cameraThumbnails, setCameraThumbnails] = useState<{[cameraId: string]: string}>({});
  const [showCameraThumbnailManager, setShowCameraThumbnailManager] = useState(false);
  const [thumbnailBasePrompt, setThumbnailBasePrompt] = useState('beautiful woman, professional studio lighting, neutral background, portrait');
  const [selectedCameraForThumbnail, setSelectedCameraForThumbnail] = useState<string | null>(null);
  const [focusedCameraForPaste, setFocusedCameraForPaste] = useState<string | null>(null);
  const [cameraViewMode, setCameraViewMode] = useState<'dropdown' | 'gallery'>(() => {
    const saved = localStorage.getItem('av_camera_view_mode');
    return (saved === 'gallery' ? 'gallery' : 'dropdown');
  });
  const cameraThumbnailInputRef = useRef<HTMLInputElement>(null);
  
  const [useTechVocab, setUseTechVocab] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<string>('');
  const [originalPrompt, setOriginalPrompt] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [imageGenerating, setImageGenerating] = useState(false);
  const [thumbnailGenerating, setThumbnailGenerating] = useState(false);
  const [applyingCameraAngle, setApplyingCameraAngle] = useState(false);
  
  // Style characteristics cache
  const [styleCache, setStyleCache] = useState<Record<string, StyleCharacteristics>>(() => {
    const saved = localStorage.getItem('styleCharacteristicsCache');
    return saved ? JSON.parse(saved) : {};
  });
  const [researchingStyle, setResearchingStyle] = useState<boolean>(false);
  
  // API Key state
  const [apiKey, setApiKey] = useState<string>(''); // Grok API key
  const [claudeApiKey, setClaudeApiKey] = useState<string>('');
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [aiProvider, setAiProvider] = useState<'grok' | 'claude'>('grok');
  const [grokModel, setGrokModel] = useState<string>('grok-2-vision-latest');
  const [grokImageModel, setGrokImageModel] = useState<string>('grok-imagine-image-pro');
  const [availableGrokModels, setAvailableGrokModels] = useState<{id: string; label?: string}[]>([]);
  const [availableGrokImageModels, setAvailableGrokImageModels] = useState<{id: string; label?: string}[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  // QM States
  const [qms, setQms] = useState<QuickModifier[]>([]);
  const [showQMModal, setShowQMModal] = useState(false);
  const [newQMLabel, setNewQMLabel] = useState('');
  const [newQMInstruction, setNewQMInstruction] = useState('');
  const [newQMLibrary, setNewQMLibrary] = useState<string[]>([]); // Variations for randomization
  const [newQMLibraryRange, setNewQMLibraryRange] = useState<LibraryRangePercent>(100); // 25/50/75/100%
  const [editingQMId, setEditingQMId] = useState<string | null>(null);
  
  // AI-assisted QM States
  const [useAIForQM, setUseAIForQM] = useState(false);
  const [aiQMStep, setAiQMStep] = useState<'label' | 'questions' | 'generating'>('label');
  const [aiQMQuestions, setAiQMQuestions] = useState<string[]>([]);
  const [aiQMAnswers, setAiQMAnswers] = useState<string[]>([]);
  const [aiQMLoading, setAiQMLoading] = useState(false);
  
  // Reference image for AI QM
  const [qmReferenceImage, setQmReferenceImage] = useState<string | null>(null);
  const [qmCopyWhat, setQmCopyWhat] = useState<string>('');
  const qmFileInputRef = React.useRef<HTMLInputElement>(null);
  
  // AI Mode type: 'image' or 'questions' or 'gallery'
  const [aiQMMode, setAiQMMode] = useState<'image' | 'questions' | 'gallery'>('image');
  
  // Gallery scanner states
  const [galleryUrls, setGalleryUrls] = useState(''); // Multiple URLs, one per line
  const [galleryMaxImages, setGalleryMaxImages] = useState(() => {
    const saved = localStorage.getItem('av_gallery_max_images');
    const n = saved ? parseInt(saved, 10) : 80;
    return isNaN(n) || n < 10 ? 80 : Math.min(n, 500);
  });
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [gallerySelectedImages, setGallerySelectedImages] = useState<Set<string>>(new Set()); // Which images to use for QM
  const [galleryScanLoading, setGalleryScanLoading] = useState(false);
  
  // Template variables states (for applying QM)
  const [templateVars, setTemplateVars] = useState<{name: string; options: string[]; selected: string}[]>([]);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [pendingQM, setPendingQM] = useState<QuickModifier | null>(null);
  const [galleryCheckboxes, setGalleryCheckboxes] = useState({
    lighting: false,
    poses: false,
    bodyTypes: false,
    colorGrading: false,
    environment: false,
    cameraAngles: false,
    composition: false,
    mood: false,
    skinTexture: false,
    clothing: false,
  });
  const [galleryCustomCopy, setGalleryCustomCopy] = useState('');

  // Batch queue: apply multiple modifiers or instructions in sequence
  const [batchQueueModifiers, setBatchQueueModifiers] = useState<string[]>([]); // qm ids
  const [batchQueueInstructions, setBatchQueueInstructions] = useState<string[]>([]); // instruction ids

  // Special Instructions
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [applyingSpecial, setApplyingSpecial] = useState(false);
  const [savedInstructions, setSavedInstructions] = useState<{id: string; text: string; name: string}[]>([]);
  const [showSaveInstructionName, setShowSaveInstructionName] = useState(false);
  const [pendingInstructionText, setPendingInstructionText] = useState('');
  const [newInstructionName, setNewInstructionName] = useState('');
  const [editingInstructionId, setEditingInstructionId] = useState<string | null>(null);
  const [editingInstructionName, setEditingInstructionName] = useState('');
  
  // Focus Field - what to focus on describing
  const [focusField, setFocusField] = useState('');
  const [focusExclusive, setFocusExclusive] = useState(false); // If true, ONLY describe focus subject
  
  // File input ref for upload button
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Feature 5: Region Selection
  const [regionSelection, setRegionSelection] = useState<RegionSelection | null>(null);
  const [isDrawingRegion, setIsDrawingRegion] = useState(false);
  const [regionStart, setRegionStart] = useState<{x: number; y: number} | null>(null);
  const [regionModeEnabled, setRegionModeEnabled] = useState(false); // Toggle for region selection
  const imageContainerRef = useRef<HTMLDivElement>(null);
  
  // Feature 7: EXIF Metadata
  const [exifData, setExifData] = useState<{[key: string]: string} | null>(null);
  const [showExifInPrompt, setShowExifInPrompt] = useState(false);
  
  // Feature 10: Variation Generator
  const [variations, setVariations] = useState<string[]>([]);
  const [variationsLoading, setVariationsLoading] = useState(false);
  const [showVariationsModal, setShowVariationsModal] = useState(false);
  
  // Feature 12: Prompt Merging
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [selectedPromptsForMerge, setSelectedPromptsForMerge] = useState<string[]>([]);
  const [mergeLoading, setMergeLoading] = useState(false);
  const [customMergePrompt, setCustomMergePrompt] = useState('');
  
  // Feature 16: Prompt Ratings
  const [promptRatings, setPromptRatings] = useState<PromptRating[]>([]);
  const [showRatingsModal, setShowRatingsModal] = useState(false);
  
  // Feature 21: Drag & Drop QM Reordering
  const [draggedQMId, setDraggedQMId] = useState<string | null>(null);
  
  // Feature 22: QM Folders
  const [qmFolders, setQmFolders] = useState<string[]>(['Default']);
  const [selectedQMFolder, setSelectedQMFolder] = useState<string>('All');
  const [newFolderName, setNewFolderName] = useState('');
  
  // Feature 23: Creative Assistant
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  
  // Widget Layout System
  const [widgetOrder, setWidgetOrder] = useState<WidgetConfig[]>(() => {
    const saved = localStorage.getItem('av_widget_layout');
    if (saved) {
      try {
        const parsedLayout: WidgetConfig[] = JSON.parse(saved);
        // Migrate: Add any new widgets from DEFAULT_WIDGET_ORDER that aren't in saved layout
        const savedIds = new Set(parsedLayout.map(w => w.id));
        const newWidgets = DEFAULT_WIDGET_ORDER.filter(w => !savedIds.has(w.id));
        if (newWidgets.length > 0) {
          // Insert new widgets at their default positions
          const mergedLayout = [...parsedLayout];
          newWidgets.forEach(newWidget => {
            // Find the default index and try to insert near that position
            const defaultIndex = DEFAULT_WIDGET_ORDER.findIndex(w => w.id === newWidget.id);
            // Find the widget that comes before this one in the default order
            const prevWidget = DEFAULT_WIDGET_ORDER[defaultIndex - 1];
            if (prevWidget) {
              const prevIndex = mergedLayout.findIndex(w => w.id === prevWidget.id);
              if (prevIndex !== -1) {
                mergedLayout.splice(prevIndex + 1, 0, newWidget);
              } else {
                mergedLayout.push(newWidget);
              }
            } else {
              // Insert at the beginning of its column
              const sameColumnIndex = mergedLayout.findIndex(w => w.column === newWidget.column);
              if (sameColumnIndex !== -1) {
                mergedLayout.splice(sameColumnIndex, 0, newWidget);
              } else {
                mergedLayout.push(newWidget);
              }
            }
          });
          // Save the migrated layout
          localStorage.setItem('av_widget_layout', JSON.stringify(mergedLayout));
          return mergedLayout;
        }
        return parsedLayout;
      } catch { return DEFAULT_WIDGET_ORDER; }
    }
    return DEFAULT_WIDGET_ORDER;
  });
  const [draggingWidgetId, setDraggingWidgetId] = useState<WidgetId | null>(null);
  const [showLayoutModal, setShowLayoutModal] = useState(false);
  const [layoutDragIndex, setLayoutDragIndex] = useState<number | null>(null);
  
  // Feature 24: Reference Image Blending
  const [styleReferenceImage, setStyleReferenceImage] = useState<string | null>(null);
  const [blendMode, setBlendMode] = useState<'subject' | 'style' | 'both'>('subject');
  const styleImageInputRef = useRef<HTMLInputElement>(null);
  const styleRefPasteAreaRef = useRef<HTMLDivElement>(null);
  const [styleRefCopyOptions, setStyleRefCopyOptions] = useState<Set<string>>(() => new Set());
  const [styleRefCustomInput, setStyleRefCustomInput] = useState('');
  const [styleRefSessionCustoms, setStyleRefSessionCustoms] = useState<string[]>([]);
  const [styleRefCustomOptions, setStyleRefCustomOptions] = useState<string[]>(() => {
    const saved = localStorage.getItem('av_style_ref_custom_options');
    return saved ? JSON.parse(saved) : [];
  });

  // Likes/Preferences System
  const [likedPrompts, setLikedPrompts] = useState<LikedPrompt[]>([]);
  const [surpriseLoading, setSurpriseLoading] = useState(false);
  const [showLikesModal, setShowLikesModal] = useState(false);

  // Prompt Element Library System
  const [promptElements, setPromptElements] = useState<PromptElement[]>(() => {
    const saved = localStorage.getItem('av_prompt_elements');
    return saved ? JSON.parse(saved) : [];
  });
  const [showElementLibrary, setShowElementLibrary] = useState(false);
  const [showExtractModal, setShowExtractModal] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractedElements, setExtractedElements] = useState<Partial<PromptElement>[]>([]);
  const [elementLibraryFilter, setElementLibraryFilter] = useState<PromptElementCategory | 'all'>('all');
  const [elementLibrarySearch, setElementLibrarySearch] = useState('');
  const [selectedElementsToInject, setSelectedElementsToInject] = useState<string[]>([]);
  const [showInjectPanel, setShowInjectPanel] = useState(false);
  const [manualElementCategory, setManualElementCategory] = useState<PromptElementCategory>('custom');
  const [manualElementLabel, setManualElementLabel] = useState('');
  const [manualElementValue, setManualElementValue] = useState('');

  // System Prompt State
  const [systemPrompt, setSystemPrompt] = useState<string>(DEFAULT_SYSTEM_PROMPT);
  const [showSystemPromptModal, setShowSystemPromptModal] = useState(false);
  const [tempSystemPrompt, setTempSystemPrompt] = useState<string>('');
  
  // Saved Prompts (Presets)
  const [savedPrompts, setSavedPrompts] = useState<{id: string; name: string; prompt: string}[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('default');
  const [showSavePromptInput, setShowSavePromptInput] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  // Roleplay State
  const [roleplayPrompt, setRoleplayPrompt] = useState<string>(DEFAULT_ROLEPLAY_PROMPT);
  const [roleplayResult, setRoleplayResult] = useState<string>('');
  const [roleplayLoading, setRoleplayLoading] = useState(false);
  const [showRoleplayPromptModal, setShowRoleplayPromptModal] = useState(false);
  const [tempRoleplayPrompt, setTempRoleplayPrompt] = useState<string>('');
  
  // Roleplay Character Card Modal
  const [showRoleplayCardModal, setShowRoleplayCardModal] = useState(false);
  const [rpCharName, setRpCharName] = useState('');
  const [rpCharBio, setRpCharBio] = useState('');
  const [rpPersonality, setRpPersonality] = useState('');
  const [rpScenario, setRpScenario] = useState('');
  const [rpFirstMessage, setRpFirstMessage] = useState('');
  const [rpGenerating, setRpGenerating] = useState(false);
  
  // Roleplay traits
  const allTraits = {
    // Body type
    skinny: 'Skinny',
    curvy: 'Curvy', 
    petite: 'Petite',
    athletic: 'Athletic',
    thicc: 'Thicc',
    // Breasts
    smallBreasts: 'Small Breasts',
    largeBreasts: 'Large Breasts',
    perkyBreasts: 'Perky Breasts',
    // Butt
    bubblebutt: 'Bubblebutt',
    roundButt: 'Round Butt',
    // Other physical
    barefoot: 'Barefoot',
    longLegs: 'Long Legs',
    // Pubic hair
    noPubicHair: 'No Pubic Hair',
    trimmedPubicHair: 'Trimmed Pubic Hair',
    bushyPubicHair: 'Bushy Pubic Hair',
    // Experience
    virgin: 'Virgin',
    inexperienced: 'Inexperienced',
    experienced: 'Experienced',
    // Personality
    shy: 'Shy',
    bold: 'Bold',
    submissive: 'Submissive',
    dominant: 'Dominant',
    playful: 'Playful',
    innocent: 'Innocent',
    naughty: 'Naughty',
    teasing: 'Teasing',
    // State
    drunk: 'Drunk',
    horny: 'Horny',
    wet: 'Wet',
    tight: 'Tight',
    sensitive: 'Sensitive',
  };
  const [rpTraits, setRpTraits] = useState<Record<string, boolean>>(
    Object.keys(allTraits).reduce((acc, key) => ({ ...acc, [key]: false }), {})
  );

  useEffect(() => {
    const savedQms = localStorage.getItem('av_qms');
    if (savedQms) {
      const parsed = JSON.parse(savedQms) as QuickModifier[];
      setQms([...parsed].sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' })));
    }
    
    const savedApiKey = localStorage.getItem('av_grok_api_key');
    if (savedApiKey) setApiKey(savedApiKey);
    
    const savedClaudeKey = localStorage.getItem('av_claude_api_key');
    if (savedClaudeKey) setClaudeApiKey(savedClaudeKey);
    
    const savedProvider = localStorage.getItem('av_ai_provider') as 'grok' | 'claude' | null;
    if (savedProvider) setAiProvider(savedProvider);
    
    const savedGrokModel = localStorage.getItem('av_grok_model');
    if (savedGrokModel) {
      // Migrate legacy values
      const migrated = savedGrokModel === 'grok-4.1' ? 'grok-4-1-fast-reasoning' : savedGrokModel === 'grok-2' ? 'grok-2-vision-latest' : savedGrokModel;
      setGrokModel(migrated);
    }
    const savedGrokImageModel = localStorage.getItem('av_grok_image_model');
    if (savedGrokImageModel) setGrokImageModel(savedGrokImageModel);
    
    // Show API key modal if no key for the selected provider
    if (!savedApiKey && !savedClaudeKey) {
      setShowApiKeyModal(true);
    }
    
    const savedSystemPrompt = localStorage.getItem('av_system_prompt');
    if (savedSystemPrompt) setSystemPrompt(savedSystemPrompt);

    const savedRoleplayPrompt = localStorage.getItem('av_roleplay_prompt');
    if (savedRoleplayPrompt) setRoleplayPrompt(savedRoleplayPrompt);

    const savedLikes = localStorage.getItem('av_liked_prompts');
    if (savedLikes) {
      const parsed = JSON.parse(savedLikes);
      // Migrate: string[] -> LikedPrompt[]
      const migrated = Array.isArray(parsed) ? parsed.map((p: any) => 
        typeof p === 'string' ? { prompt: p, thumbnail: undefined } : { prompt: p.prompt, thumbnail: p.thumbnail }
      ) : [];
      setLikedPrompts(migrated);
    }
    
    // Load saved prompt presets
    const savedPresets = localStorage.getItem('av_prompt_presets');
    if (savedPresets) setSavedPrompts(JSON.parse(savedPresets));
    
    const activePresetId = localStorage.getItem('av_active_preset_id');
    if (activePresetId) setSelectedPresetId(activePresetId);
    
    // Load saved special instructions (migrate old format: add name from text if missing)
    const savedSpecialInstr = localStorage.getItem('av_saved_instructions');
    if (savedSpecialInstr) {
      const parsed = JSON.parse(savedSpecialInstr) as {id: string; text: string; name?: string}[];
      const migrated = (Array.isArray(parsed) ? parsed : []).map((s: {id: string; text: string; name?: string}) => ({
        id: s.id,
        text: s.text,
        name: s.name ?? (s.text.length > 35 ? s.text.slice(0, 35) + '...' : s.text),
      }));
      setSavedInstructions([...migrated].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })));
    }
    
    // Load prompt ratings
    const savedRatings = localStorage.getItem('av_prompt_ratings');
    if (savedRatings) {
      const parsed = JSON.parse(savedRatings) as PromptRating[];
      const sanitized = (Array.isArray(parsed) ? parsed : []).map(({ id, prompt, rating, timestamp }) => ({ id, prompt, rating, timestamp }));
      setPromptRatings(sanitized);
    }
    
    // Load QM folders
    const savedFolders = localStorage.getItem('av_qm_folders');
    if (savedFolders) setQmFolders(JSON.parse(savedFolders));
  }, []);

  useEffect(() => {
    localStorage.setItem('av_qms', JSON.stringify(qms));
  }, [qms]);
  
  useEffect(() => {
    localStorage.setItem('av_prompt_presets', JSON.stringify(savedPrompts));
  }, [savedPrompts]);
  
  useEffect(() => {
    localStorage.setItem('av_saved_instructions', JSON.stringify(savedInstructions));
  }, [savedInstructions]);
  
  useEffect(() => {
    try {
      localStorage.setItem('av_prompt_ratings', JSON.stringify(promptRatings));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'QuotaExceededError') {
        setError('Storage full: clear some rated prompts in ⭐ History');
      }
    }
  }, [promptRatings]);
  
  useEffect(() => {
    localStorage.setItem('av_qm_folders', JSON.stringify(qmFolders));
  }, [qmFolders]);

  useEffect(() => {
    localStorage.setItem('av_gallery_max_images', String(galleryMaxImages));
  }, [galleryMaxImages]);
  
  // Save style characteristics cache
  useEffect(() => {
    localStorage.setItem('styleCharacteristicsCache', JSON.stringify(styleCache));
  }, [styleCache]);
  
  // Save camera presets
  useEffect(() => {
    localStorage.setItem('av_camera_presets', JSON.stringify(savedCameraPresets));
  }, [savedCameraPresets]);
  
  // Load camera thumbnails on mount
  useEffect(() => {
    if (window.electronAPI?.listThumbnails) {
      const migrateFromStorage = async () => {
        try {
          const saved = localStorage.getItem('av_camera_thumbnails');
          if (saved && window.electronAPI?.saveThumbnail) {
            const parsed = JSON.parse(saved) as Record<string, string>;
            if (typeof parsed === 'object' && parsed !== null) {
              for (const [id, v] of Object.entries(parsed)) {
                if (typeof v === 'string' && v.startsWith('data:image')) {
                  const thumb = await resizeToThumbnail(v, 128);
                  await window.electronAPI.saveThumbnail(id, thumb);
                }
              }
              localStorage.removeItem('av_camera_thumbnails');
            }
          }
        } catch { /* ignore */ }
      };
      migrateFromStorage().then(() => {
        return window.electronAPI?.listThumbnails?.() ?? Promise.resolve([]);
      }).then(ids => {
        if (ids.length === 0) return;
        Promise.all(ids.map((id: string) => window.electronAPI?.loadThumbnail?.(id) ?? Promise.resolve(null))).then(urls => {
          const map: Record<string, string> = {};
          ids.forEach((id: string, i: number) => { if (urls[i]) map[id] = urls[i]!; });
          setCameraThumbnails(prev => ({ ...prev, ...map }));
        });
      });
    } else {
      try {
        const saved = localStorage.getItem('av_camera_thumbnails');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (typeof parsed === 'object' && parsed !== null) {
            const entries = Object.entries(parsed) as [string, string][];
            const hasLarge = entries.some(([, v]) => typeof v === 'string' && v.startsWith('data:image') && v.length > 100000);
            if (hasLarge) {
              Promise.all(entries.map(([id, v]) => 
                typeof v === 'string' && v.startsWith('data:image') ? resizeToThumbnail(v, 128).then(t => [id, t] as const) : Promise.resolve([id, v] as const)
              )).then(resized => {
                const map = Object.fromEntries(resized);
                setCameraThumbnails(map);
                try { localStorage.setItem('av_camera_thumbnails', JSON.stringify(map)); } catch { /* quota */ }
              });
            } else {
              setCameraThumbnails(parsed);
            }
          }
        }
      } catch {
        localStorage.removeItem('av_camera_thumbnails');
      }
    }
  }, []);

  // Save camera thumbnails to localStorage (browser only; Electron uses disk)
  useEffect(() => {
    if (window.electronAPI?.saveThumbnail) return;
    try {
      localStorage.setItem('av_camera_thumbnails', JSON.stringify(cameraThumbnails));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'QuotaExceededError') {
        setError('Storage full: delete some camera thumbnails or clear app data');
      }
    }
  }, [cameraThumbnails]);
  
  // Save camera view mode preference
  useEffect(() => {
    localStorage.setItem('av_camera_view_mode', cameraViewMode);
  }, [cameraViewMode]);
  
  // Save prompt elements library
  useEffect(() => {
    localStorage.setItem('av_prompt_elements', JSON.stringify(promptElements));
  }, [promptElements]);
  
  // Save current camera settings as a preset
  const saveCameraPreset = () => {
    if (!newCameraPresetName.trim()) return;
    if (camera === 'none') return;
    
    const newPreset: CameraPreset = {
      id: `cam_preset_${Date.now()}`,
      name: newCameraPresetName.trim(),
      cameraId: camera,
      customCamera: camera === 'custom' ? customCamera : '',
      intensity: cameraIntensity
    };
    
    setSavedCameraPresets(prev => [...prev, newPreset]);
    setNewCameraPresetName('');
    setShowSaveCameraPreset(false);
  };
  
  // Load a camera preset
  const loadCameraPreset = (preset: CameraPreset) => {
    setCamera(preset.cameraId);
    if (preset.cameraId === 'custom') {
      setCustomCamera(preset.customCamera);
    }
    setCameraIntensity(preset.intensity);
    // Apply to prompt immediately
    setTimeout(() => {
      applyCameraToPrompt(preset.cameraId, preset.customCamera, preset.intensity);
    }, 0);
  };
  
  // Delete a camera preset
  const deleteCameraPreset = (id: string) => {
    setSavedCameraPresets(prev => prev.filter(p => p.id !== id));
  };
  
  // Handle camera thumbnail upload
  const handleCameraThumbnailUpload = async (cameraId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      const thumbnail = await resizeToThumbnail(dataUrl, 128);
      if (window.electronAPI?.saveThumbnail) {
        try {
          await window.electronAPI.saveThumbnail(cameraId, thumbnail);
          setCameraThumbnails(prev => ({ ...prev, [cameraId]: thumbnail }));
        } catch (err) {
          setError('Failed to save thumbnail');
        }
      } else {
        setCameraThumbnails(prev => ({ ...prev, [cameraId]: thumbnail }));
      }
    };
    reader.readAsDataURL(file);
  };
  
  // Handle paste for camera thumbnails
  const handleCameraThumbnailPaste = useCallback((e: ClipboardEvent) => {
    if (!showCameraThumbnailManager || !focusedCameraForPaste) return;
    
    const items = e.clipboardData?.items;
    if (!items) return;
    
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) {
          handleCameraThumbnailUpload(focusedCameraForPaste, file);
          // Move to next camera without thumbnail
          const cameras = CAMERAS.filter(c => c.id !== 'none' && c.id !== 'custom');
          const currentIndex = cameras.findIndex(c => c.id === focusedCameraForPaste);
          const nextCamera = cameras.slice(currentIndex + 1).find(c => !cameraThumbnails[c.id]);
          setFocusedCameraForPaste(nextCamera?.id || null);
        }
        break;
      }
    }
  }, [showCameraThumbnailManager, focusedCameraForPaste, cameraThumbnails]);
  
  // Listen for paste events when thumbnail manager is open
  useEffect(() => {
    if (showCameraThumbnailManager) {
      document.addEventListener('paste', handleCameraThumbnailPaste);
      return () => document.removeEventListener('paste', handleCameraThumbnailPaste);
    }
  }, [showCameraThumbnailManager, handleCameraThumbnailPaste]);
  
  // Delete camera thumbnail
  const deleteCameraThumbnail = (cameraId: string) => {
    if (window.electronAPI?.deleteThumbnail) {
      window.electronAPI.deleteThumbnail(cameraId);
    }
    setCameraThumbnails(prev => {
      const updated = { ...prev };
      delete updated[cameraId];
      return updated;
    });
  };
  
  // Generate prompt for creating thumbnail in external tool (like ComfyUI)
  const generateThumbnailPrompt = (cameraId: string) => {
    const cam = CAMERAS.find(c => c.id === cameraId);
    if (!cam || !cam.characteristics) return thumbnailBasePrompt;
    return `${thumbnailBasePrompt}, ${cam.characteristics}, shot on ${cam.label}`;
  };
  
  // Copy all thumbnail prompts to clipboard
  const copyAllThumbnailPrompts = () => {
    const prompts = CAMERAS
      .filter(c => c.id !== 'none' && c.id !== 'custom' && c.characteristics)
      .map(c => `--- ${c.label} ---\n${generateThumbnailPrompt(c.id)}`)
      .join('\n\n');
    navigator.clipboard.writeText(prompts);
  };

  // Generate thumbnails for all camera presets via Grok image API
  const generateAllThumbnails = async () => {
    if (!apiKey) {
      setShowApiKeyModal(true);
      return;
    }
    const cameras = CAMERAS.filter(c => c.id !== 'none' && c.id !== 'custom' && c.characteristics);
    if (!thumbnailBasePrompt.trim()) {
      setError('Enter a base prompt first');
      return;
    }
    setThumbnailGenerating(true);
    setError(null);
    const failed: string[] = [];
    const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
    const callWithRetry = async (prompt: string, maxRetries = 3): Promise<string> => {
      for (let i = 0; i < maxRetries; i++) {
        try {
          return await callGrokImageAPI(apiKey, prompt, undefined, grokImageModel);
        } catch (e) {
          if (i === maxRetries - 1) throw e;
          await delay(2000 * (i + 1)); // 2s, 4s, 6s backoff
        }
      }
      throw new Error('Max retries exceeded');
    };
    try {
      for (const cam of cameras) {
        const prompt = generateThumbnailPrompt(cam.id);
        try {
          const dataUrl = await callWithRetry(prompt);
          const thumbnail = await resizeToThumbnail(dataUrl, 128);
          if (window.electronAPI?.saveThumbnail) {
            await window.electronAPI.saveThumbnail(cam.id, thumbnail);
          }
          setCameraThumbnails(prev => ({ ...prev, [cam.id]: thumbnail }));
        } catch (e: any) {
          failed.push(cam.label);
          setError(`Failed: ${failed.join(', ')} — continuing...`);
        }
        await delay(2500); // 2.5s between requests to avoid rate limits
      }
      if (failed.length > 0) {
        setError(`Completed. Failed: ${failed.join(', ')} (likely rate limit – try again later)`);
      } else {
        setError(null);
      }
    } finally {
      setThumbnailGenerating(false);
    }
  };
  
  // Apply camera/film simulation to existing prompt (live update)
  const applyCameraToPrompt = useCallback((cameraId: string, customCameraValue: string, intensity: number) => {
    if (!result) return; // No prompt to update
    if (cameraId === 'none') {
      // Remove camera section if set to none
      const cleanedPrompt = result
        .replace(/\n*(?:Camera\/Film|Film Simulation|Shot on|Film Stock):[^\n]*(?:\n|$)/gi, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (cleanedPrompt !== result) {
        setResult(cleanedPrompt);
      }
      return;
    }
    
    // Get camera characteristics
    const selectedCamera = CAMERAS.find(c => c.id === cameraId);
    let cameraName = '';
    let characteristics = '';
    
    if (cameraId === 'custom' && customCameraValue) {
      cameraName = customCameraValue;
      // Check cache for custom camera
      const cacheKey = `camera_${customCameraValue.toLowerCase().trim()}`;
      characteristics = styleCache[cacheKey]?.characteristics || '';
    } else if (selectedCamera) {
      cameraName = selectedCamera.label;
      characteristics = selectedCamera.characteristics;
    }
    
    if (!cameraName) return;
    
    // Build the camera section text based on intensity
    let cameraText = '';
    const intensityLabel = intensity < 33 ? 'subtle' : intensity < 66 ? 'moderate' : 'strong';
    
    if (characteristics) {
      // Adjust characteristics based on intensity
      if (intensity < 33) {
        cameraText = `\n\nFilm Simulation: Hint of ${cameraName} - ${characteristics.split(',').slice(0, 2).join(',').trim()}`;
      } else if (intensity < 66) {
        cameraText = `\n\nFilm Simulation: ${cameraName} - ${characteristics}`;
      } else {
        cameraText = `\n\nFilm Simulation: Strong ${cameraName} aesthetic - ${characteristics}, pronounced film characteristics`;
      }
    } else {
      cameraText = `\n\nFilm Simulation: Shot on ${cameraName}, ${intensityLabel} film emulation`;
    }
    
    // Check if prompt already has a camera/film section
    const cameraRegex = /\n*(?:Camera\/Film|Film Simulation|Shot on|Film Stock):[^\n]*(?:\n|$)/gi;
    
    if (cameraRegex.test(result)) {
      // Replace existing camera section
      const updatedPrompt = result.replace(cameraRegex, cameraText + '\n').trim();
      setResult(updatedPrompt);
    } else {
      // Append camera section at the end
      setResult(result.trim() + cameraText);
    }
  }, [result, styleCache]);

  // Handle camera selection change - apply to prompt immediately
  const handleCameraChange = (newCameraId: string) => {
    setCamera(newCameraId);
    // Apply to prompt after state updates
    setTimeout(() => {
      applyCameraToPrompt(newCameraId, customCamera, cameraIntensity);
    }, 0);
  };
  
  // Handle custom camera change
  const handleCustomCameraChange = (value: string) => {
    setCustomCamera(value);
    if (camera === 'custom' && value.trim()) {
      setTimeout(() => {
        applyCameraToPrompt('custom', value, cameraIntensity);
      }, 300); // Debounce for typing
    }
  };
  
  // Handle intensity change
  const handleCameraIntensityChange = (value: number) => {
    setCameraIntensity(value);
    if (camera !== 'none') {
      setTimeout(() => {
        applyCameraToPrompt(camera, customCamera, value);
      }, 0);
    }
  };
  
  // Research style characteristics using Grok's web search
  const researchStyleCharacteristics = async (name: string, type: 'photographer' | 'style' | 'camera'): Promise<string> => {
    // Check cache first
    const cacheKey = `${type}_${name.toLowerCase().trim()}`;
    if (styleCache[cacheKey]) {
      console.log(`Using cached characteristics for ${name}`);
      return styleCache[cacheKey].characteristics;
    }
    
    if (!apiKey) return '';
    
    setResearchingStyle(true);
    
    try {
      let researchPrompt: string;
      if (type === 'photographer') {
        researchPrompt = `Research the photographer "${name}" and provide a concise summary of their SIGNATURE VISUAL STYLE. Focus ONLY on:
- Lighting techniques (hard/soft, direction, contrast)
- Color palette and grading tendencies
- Composition preferences
- Mood/atmosphere they create
- Post-processing style
- Any unique visual signatures

Be specific and technical. Output ONLY the style characteristics, no biography or career info. Keep it under 300 characters.`;
      } else if (type === 'camera') {
        researchPrompt = `Research the camera or film stock "${name}" and provide a concise summary of its VISUAL CHARACTERISTICS. Focus ONLY on:
- Color rendition and tones (warm/cool, saturation)
- Grain/noise structure and amount
- Contrast and dynamic range behavior
- Highlight and shadow rendering
- Any distinctive color casts or shifts
- Overall aesthetic/mood it produces

Be specific and technical. Output ONLY the visual characteristics for image prompts. Keep it under 300 characters.`;
      } else {
        researchPrompt = `Research the visual/artistic style "${name}" and provide a concise summary of its DEFINING CHARACTERISTICS. Focus ONLY on:
- Typical lighting approach
- Color palette and tones
- Compositional elements
- Mood/atmosphere
- Textures and treatments
- Key visual signatures

Be specific and technical. Output ONLY the style characteristics, no history. Keep it under 300 characters.`;
      }

      const response = await callGrokAPI(apiKey, [
        { role: 'user', content: researchPrompt }
      ], getGrokModel(false), true); // Enable web search
      
      const characteristics = response.choices?.[0]?.message?.content || '';
      
      // Cache the result
      setStyleCache(prev => ({
        ...prev,
        [cacheKey]: {
          name,
          type,
          characteristics,
          researchedAt: Date.now()
        }
      }));
      
      console.log(`Researched and cached characteristics for ${name}:`, characteristics);
      return characteristics;
    } catch (err) {
      console.error(`Failed to research ${type} "${name}":`, err);
      return '';
    } finally {
      setResearchingStyle(false);
    }
  };
  
  // Apply style characteristics to an existing prompt
  const applyStyleToPrompt = async (
    basePrompt: string, 
    photographerName: string | null, 
    styleName: string | null,
    cameraLabel: string | null = null,  // The display name (e.g., "Fuji Superia 400")
    cameraChars: string | null = null,
    camIntensity: number = 50,
    isCustomCamera: boolean = false
  ): Promise<string> => {
    if (!apiKey) return basePrompt;
    if (!photographerName && !styleName && !cameraLabel && !cameraChars) return basePrompt;
    
    // Research characteristics (will use cache if available)
    let photographerCharacteristics = '';
    let styleCharacteristics = '';
    let cameraCharacteristics = cameraChars || '';
    
    if (photographerName && photographerName !== 'none' && photographerName !== '') {
      photographerCharacteristics = await researchStyleCharacteristics(photographerName, 'photographer');
    }
    if (styleName && styleName !== 'none' && styleName !== '') {
      styleCharacteristics = await researchStyleCharacteristics(styleName, 'style');
    }
    // For custom cameras, research online
    if (isCustomCamera && cameraLabel && !cameraCharacteristics) {
      cameraCharacteristics = await researchStyleCharacteristics(cameraLabel, 'camera');
    }
    
    if (!photographerCharacteristics && !styleCharacteristics && !cameraCharacteristics) return basePrompt;
    
    // Build the style application prompt
    let styleInfo = '';
    if (photographerCharacteristics) {
      styleInfo += `\n\nPHOTOGRAPHER STYLE (${photographerName}):\n${photographerCharacteristics}`;
    }
    if (styleCharacteristics) {
      styleInfo += `\n\nVISUAL STYLE (${styleName}):\n${styleCharacteristics}`;
    }
    if (cameraCharacteristics && cameraLabel) {
      // Map intensity to descriptive words
      const intensityWord = camIntensity <= 25 ? 'subtle hint of' : 
                           camIntensity <= 50 ? 'moderate' :
                           camIntensity <= 75 ? 'strong' : 'dominant';
      styleInfo += `\n\nCAMERA/FILM STOCK: ${cameraLabel}\nIntensity: ${intensityWord}\nCharacteristics: ${cameraCharacteristics}`;
    }
    
    const enhancePrompt = `You are an expert prompt enhancer. Your task is to ADD STYLE CHARACTERISTICS to an existing image prompt WITHOUT changing its core meaning or content.

ORIGINAL PROMPT:
${basePrompt}

STYLE TO APPLY:${styleInfo}

RULES:
1. PRESERVE the original prompt's subject, pose, setting, and all described elements EXACTLY
2. ADD style-appropriate descriptors that enhance how these elements are presented
3. Incorporate the style's lighting, color, mood, and atmosphere characteristics
4. Do NOT add new subjects, change the scene, or alter what's being described
5. The result should read as ONE cohesive prompt, not the original + additions
6. Keep the enhanced prompt approximately the same length as the original (within 20%)
${cameraLabel ? `7. IMPORTANT: Explicitly mention "${cameraLabel}" film/camera look in the output prompt. Include it naturally like "shot on ${cameraLabel}" or "${cameraLabel} film aesthetic" or "${cameraLabel} color rendering".
8. Apply the ${cameraLabel} characteristics with ${camIntensity <= 25 ? 'subtlety - just a hint' : camIntensity <= 50 ? 'moderate presence' : camIntensity <= 75 ? 'strong influence' : 'dominant, unmistakable effect - make it obvious'}.` : ''}

OUTPUT ONLY the enhanced prompt with style applied. No explanations.`;

    try {
      const response = await callGrokAPI(apiKey, [
        { role: 'user', content: enhancePrompt }
      ], getGrokModel(false));
      
      return response.choices?.[0]?.message?.content || basePrompt;
    } catch (err) {
      console.error('Failed to apply style to prompt:', err);
      return basePrompt;
    }
  };
  
  // Save widget layout
  useEffect(() => {
    localStorage.setItem('av_widget_layout', JSON.stringify(widgetOrder));
  }, [widgetOrder]);
  
  // Widget drag handlers
  const handleWidgetDragStart = (e: React.DragEvent, id: WidgetId) => {
    setDraggingWidgetId(id);
    e.dataTransfer.effectAllowed = 'move';
  };
  
  const handleWidgetDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };
  
  const handleWidgetDrop = (e: React.DragEvent, targetId: WidgetId) => {
    e.preventDefault();
    if (!draggingWidgetId || draggingWidgetId === targetId) {
      setDraggingWidgetId(null);
      return;
    }
    
    const newOrder = [...widgetOrder];
    const draggedIndex = newOrder.findIndex(w => w.id === draggingWidgetId);
    const targetIndex = newOrder.findIndex(w => w.id === targetId);
    
    if (draggedIndex !== -1 && targetIndex !== -1) {
      // Get the dragged widget and update its column to match target
      const [draggedWidget] = newOrder.splice(draggedIndex, 1);
      const targetWidget = newOrder[targetIndex > draggedIndex ? targetIndex - 1 : targetIndex];
      draggedWidget.column = targetWidget?.column || 'left';
      newOrder.splice(targetIndex, 0, draggedWidget);
      setWidgetOrder(newOrder);
    }
    
    setDraggingWidgetId(null);
  };
  
  const toggleWidgetCollapse = (id: WidgetId) => {
    setWidgetOrder(prev => prev.map(w => 
      w.id === id ? { ...w, collapsed: !w.collapsed } : w
    ));
  };
  
  const resetWidgetLayout = () => {
    setWidgetOrder(DEFAULT_WIDGET_ORDER);
    localStorage.removeItem('av_widget_layout');
  };
  
  // Helper to check if a widget is visible
  const isWidgetVisible = (id: WidgetId) => {
    const widget = widgetOrder.find(w => w.id === id);
    return widget ? !widget.collapsed : true;
  };
  
  // Get widgets for a specific column in order
  const getColumnWidgets = (column: 'left' | 'right') => 
    widgetOrder.filter(w => w.column === column);

  // Convenience flags for camera widget placement
  const cameraInLeftColumn = getColumnWidgets('left').some(w => w.id === 'camera-simulation');
  const cameraInRightColumn = getColumnWidgets('right').some(w => w.id === 'camera-simulation');
  
  // Feature 19: Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // ⌘+G or Ctrl+G: Generate prompt
      if ((e.metaKey || e.ctrlKey) && e.key === 'g') {
        e.preventDefault();
        if (image && getCurrentApiKey()) {
          generatePrompt();
        }
      }
      // ⌘+Enter: Apply special instructions
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (result && specialInstructions) {
          applySpecialInstructions();
        }
      }
      // ⌘+Shift+C: Copy result
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'c') {
        e.preventDefault();
        if (result) {
          navigator.clipboard.writeText(result);
        }
      }
      // ⌘+V: Generate variations
      if ((e.metaKey || e.ctrlKey) && e.key === 'v' && e.shiftKey) {
        e.preventDefault();
        if (result) {
          generateVariations();
        }
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [image, result, specialInstructions]);

  const saveGrokApiKey = (key: string) => {
    setApiKey(key);
    localStorage.setItem('av_grok_api_key', key);
  };
  
  const saveClaudeApiKey = (key: string) => {
    setClaudeApiKey(key);
    localStorage.setItem('av_claude_api_key', key);
  };
  
  const switchProvider = (provider: 'grok' | 'claude') => {
    setAiProvider(provider);
    localStorage.setItem('av_ai_provider', provider);
  };
  
  // Get current API key based on provider
  const getCurrentApiKey = () => aiProvider === 'grok' ? apiKey : claudeApiKey;

  // Get Grok API model ID for chat
  const getGrokModel = (_needsVision: boolean = true): string => grokModel;

  const saveGrokModel = (model: string) => {
    setGrokModel(model);
    localStorage.setItem('av_grok_model', model);
  };

  const saveGrokImageModel = (model: string) => {
    setGrokImageModel(model);
    localStorage.setItem('av_grok_image_model', model);
  };

  // Fetch available models from xAI API
  const fetchGrokModels = useCallback(async () => {
    if (!apiKey) return;
    setModelsLoading(true);
    try {
      const fetchList = async (endpoint: string): Promise<{id: string; label?: string}[]> => {
        if (window.electronAPI?.grokAPIGet) {
          const res = await window.electronAPI.grokAPIGet({ endpoint, apiKey });
          const data = res?.data ?? res?.language_models ?? res?.image_generation_models;
          if (Array.isArray(data)) {
            return data.map((m: any) => ({ id: m.id || m.name || String(m), label: m.id || m.name }));
          }
          if (res?.data) return res.data.map((m: any) => ({ id: m.id || m.name, label: m.id || m.name }));
        }
        const resp = await fetch(`https://api.x.ai/v1${endpoint}`, {
          headers: { 'Authorization': `Bearer ${apiKey}` },
        });
        if (!resp.ok) return [];
        const json = await resp.json();
        const arr = json?.data ?? json?.language_models ?? json?.image_generation_models ?? [];
        return Array.isArray(arr) ? arr.map((m: any) => ({ id: m.id || m.name || String(m), label: m.id || m.name })) : [];
      };
      const [lang, img] = await Promise.all([
        fetchList('/language-models'),
        fetchList('/image-generation-models'),
      ]);
      if (lang.length) setAvailableGrokModels(lang);
      else setAvailableGrokModels([
        { id: 'grok-2-vision-latest', label: 'grok-2-vision-latest' },
        { id: 'grok-2-latest', label: 'grok-2-latest' },
        { id: 'grok-4-1-fast-reasoning', label: 'grok-4-1-fast-reasoning' },
      ]);
      if (img.length) setAvailableGrokImageModels(img);
      else setAvailableGrokImageModels([
        { id: 'grok-imagine-image', label: 'grok-imagine-image' },
        { id: 'grok-imagine-image-pro', label: 'grok-imagine-image-pro' },
      ]);
    } catch {
      setAvailableGrokModels([
        { id: 'grok-2-vision-latest', label: 'grok-2-vision-latest' },
        { id: 'grok-2-latest', label: 'grok-2-latest' },
        { id: 'grok-4-1-fast-reasoning', label: 'grok-4-1-fast-reasoning' },
      ]);
      setAvailableGrokImageModels([
        { id: 'grok-imagine-image', label: 'grok-imagine-image' },
        { id: 'grok-imagine-image-pro', label: 'grok-imagine-image-pro' },
      ]);
    } finally {
      setModelsLoading(false);
    }
  }, [apiKey]);

  // Fetch available Grok models when API key is set
  useEffect(() => {
    if (apiKey) fetchGrokModels();
  }, [apiKey, fetchGrokModels]);

  // Clear original prompt when image is removed (new image = new generation session)
  useEffect(() => {
    if (!image) setOriginalPrompt('');
  }, [image]);

  // Generate image from prompt via Grok (xAI) - requires Grok API key
  const generateImageFromPrompt = async () => {
    if (!result || !apiKey) {
      if (!apiKey) setShowApiKeyModal(true);
      else setError('Generate a prompt first');
      return;
    }
    setImageGenerating(true);
    setError(null);
    try {
      const dataUrl = await callGrokImageAPI(apiKey, result, undefined, grokImageModel);
      setGeneratedImage(dataUrl);
    } catch (err: any) {
      setError(err.message || 'Image generation failed');
    } finally {
      setImageGenerating(false);
    }
  };

  // Feature 7: Extract EXIF data from image
  const extractExifData = async (imageDataUrl: string) => {
    try {
      // Simple EXIF extraction from base64 - looks for common patterns
      const base64 = imageDataUrl.split(',')[1];
      const binary = atob(base64);
      
      // Look for EXIF markers (simplified)
      const exif: {[key: string]: string} = {};
      
      // Check for common camera info patterns in binary
      const text = binary.substring(0, 5000);
      
      // Extract camera make/model if present
      const makeMatch = text.match(/Make[\x00\s]*([A-Za-z0-9\s]+)/);
      if (makeMatch) exif['Make'] = makeMatch[1].trim();
      
      const modelMatch = text.match(/Model[\x00\s]*([A-Za-z0-9\s\-]+)/);
      if (modelMatch) exif['Model'] = modelMatch[1].trim();
      
      // For now, return basic info - full EXIF would need a library
      if (Object.keys(exif).length === 0) {
        exif['Note'] = 'No EXIF data found (may have been stripped)';
      }
      
      setExifData(exif);
    } catch {
      setExifData({ 'Note': 'Could not read EXIF data' });
    }
  };
  
  // Feature 10: Generate prompt variations
  const generateVariations = async () => {
    if (!result || !getCurrentApiKey()) return;
    
    setVariationsLoading(true);
    setShowVariationsModal(true);
    setVariations([]);
    
    try {
      const messages = [
        {
          role: 'user',
          content: `You are creating VARIATIONS of an image generation prompt. Each variation must be a COMPLETE, DETAILED prompt of similar length to the original.

ORIGINAL PROMPT (${result.length} characters):
"${result}"

YOUR TASK:
Create exactly 4 variations. Each variation MUST:
1. Be approximately the same length as the original (${Math.round(result.length * 0.8)}-${Math.round(result.length * 1.2)} characters)
2. Keep the same subject and core description
3. Change ONE major aspect significantly:
   - Variation 1: Different LIGHTING (golden hour, dramatic shadows, neon, candlelight, etc.)
   - Variation 2: Different MOOD/ATMOSPHERE (sensual, mysterious, playful, intense, dreamy)
   - Variation 3: Different CAMERA/ANGLE (close-up, wide shot, low angle, overhead, dutch angle)
   - Variation 4: Different ENVIRONMENT/SETTING (bedroom, studio, outdoor, bathroom, etc.)

CRITICAL: Each variation must be a FULL detailed prompt, not a summary. Include all anatomical details, lighting specifics, camera settings, and style elements.

OUTPUT FORMAT:
Write each complete prompt, separated by exactly "---" on its own line. No numbering, no explanations, no headers - ONLY the 4 complete prompts separated by ---`
        }
      ];
      
      let content: string;
      if (aiProvider === 'claude') {
        const response = await callClaudeAPI(claudeApiKey, messages);
        content = response.content?.[0]?.text || '';
      } else {
        const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
        content = response.choices?.[0]?.message?.content || '';
      }
      
      const vars = content.split('---').map(v => v.trim()).filter(v => v.length > 100);
      setVariations(vars.length > 0 ? vars : [content]);
      
    } catch (err: any) {
      setError(err.message || 'Failed to generate variations');
    } finally {
      setVariationsLoading(false);
    }
  };
  
  // Feature 12: Merge multiple prompts
  const mergePrompts = async () => {
    if (selectedPromptsForMerge.length < 2 || !getCurrentApiKey()) return;
    
    setMergeLoading(true);
    
    try {
      const messages = [
        {
          role: 'user',
          content: `Merge these prompts into a single cohesive prompt that combines the best elements of each. Create a unified description that flows naturally.

PROMPTS TO MERGE:
${selectedPromptsForMerge.map((p, i) => `[${i + 1}] ${p}`).join('\n\n')}

OUTPUT: Return ONLY the merged prompt, no explanations. Keep it under ${budget} characters.`
        }
      ];
      
      let content: string;
      if (aiProvider === 'claude') {
        const response = await callClaudeAPI(claudeApiKey, messages);
        content = response.content?.[0]?.text || '';
      } else {
        const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
        content = response.choices?.[0]?.message?.content || '';
      }
      
      setResult(content);
      setShowMergeModal(false);
      setSelectedPromptsForMerge([]);
      
    } catch (err: any) {
      setError(err.message || 'Failed to merge prompts');
    } finally {
      setMergeLoading(false);
    }
  };
  
  // Feature 16: Rate a prompt (imagePreview omitted from storage to avoid localStorage quota)
  const ratePrompt = (rating: 1 | 2 | 3 | 4 | 5) => {
    if (!result) return;
    
    const newRating: PromptRating = {
      id: `rating_${Date.now()}`,
      prompt: result,
      rating,
      timestamp: Date.now(),
    };
    
    setPromptRatings(prev => [...prev, newRating]);
  };
  
  // Feature 23: Creative Assistant - can create from scratch or modify
  const [assistantMode, setAssistantMode] = useState<'create' | 'modify'>('modify');
  const [creationStep, setCreationStep] = useState(0);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  
  const sendChatMessage = async () => {
    if (!chatInput.trim() || !getCurrentApiKey()) return;
    
    setChatLoading(true);
    const userMessage = chatInput.trim();
    setChatInput('');
    
    // Add user message to history
    setChatHistory(prev => [...prev, { role: 'user', content: userMessage }]);
    
    try {
      const appContext = `
APP CONTEXT (use this to answer questions about the app):
- Chat model (for prompts): ${getGrokModel(true)}
- Image generation model: ${grokImageModel}
- Character budget: ${budget}
- AI provider: ${aiProvider}
- Current prompt length: ${result ? result.length : 0} chars`;
      
      let systemContext: string;
      
      if (assistantMode === 'create' || !result) {
        // Creation mode - ask questions to understand what user wants
        systemContext = `You are a Creative Assistant for an image-to-prompt app. You help create image generation prompts from scratch AND answer questions about the app, models, and prompts.
${appContext}

CONVERSATION SO FAR:
${chatHistory.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n')}

USER'S NEW MESSAGE:
"${userMessage}"

YOUR TASK:
- If the user asks about the app, models, prompts, or settings (e.g. "what model am I using?", "what's in my prompt?", "explain the models"): Answer directly using the APP CONTEXT. Do NOT output ✨ PROMPT:
- If they want to create a prompt: If you don't have enough info yet, ask a SPECIFIC question. Focus on: subject, physical details, pose, environment, lighting, camera angle.
- If you have gathered enough details (subject, pose, setting), generate a COMPLETE prompt.

RESPONSE FORMAT:
- For app/model questions: Answer naturally, no special prefix
- If asking a question: Start with "🤔 " followed by your question
- If generating a prompt: Start with "✨ PROMPT:" followed by the complete prompt (aim for ${budget} characters)`;
      } else {
        // Modification mode - refine existing prompt
        systemContext = `You are a Creative Assistant for an image-to-prompt app. You help modify prompts AND answer questions about the app, models, and prompts.
${appContext}

CURRENT PROMPT:
"${result}"

CONVERSATION HISTORY:
${chatHistory.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n')}

USER'S REQUEST:
"${userMessage}"

YOUR TASK:
- If the user asks about the app, models, prompts, or settings: Answer directly using the APP CONTEXT. Do NOT output ✨ PROMPT:
- If they want to modify the prompt: Modify it based on their request. Be intelligent about incorporating changes.

RESPONSE FORMAT:
- For app/model questions: Answer naturally, no special prefix
- For prompt modification: Start with "✨ PROMPT:" followed by the COMPLETE modified prompt. Keep under ${budget} characters.`;
      }
      
      const messages = [{ role: 'user', content: systemContext }];
      
      let content: string;
      if (aiProvider === 'claude') {
        const response = await callClaudeAPI(claudeApiKey, messages);
        content = response.content?.[0]?.text || '';
      } else {
        const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
        content = response.choices?.[0]?.message?.content || '';
      }
      
      // Check if response contains a prompt
      if (content.includes('✨ PROMPT:')) {
        const promptMatch = content.match(/✨ PROMPT:\s*([\s\S]*)/);
        if (promptMatch) {
          const newPrompt = promptMatch[1].trim();
          setResult(newPrompt);
          setChatHistory(prev => [...prev, { role: 'assistant', content: '✅ Prompt generated! Check the output above.' }]);
          setCreationStep(0);
        }
      } else {
        // It's a question or response
        setChatHistory(prev => [...prev, { role: 'assistant', content }]);
        setCreationStep(prev => prev + 1);
      }
      
      // Scroll to bottom
      setTimeout(() => {
        chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
      }, 100);
      
    } catch (err: any) {
      setError(err.message || 'Failed to process request');
      setChatHistory(prev => [...prev, { role: 'assistant', content: '❌ Error: ' + (err.message || 'Something went wrong') }]);
    } finally {
      setChatLoading(false);
    }
  };
  
  // Feature 5: Handle region selection on image
  const handleRegionMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!imageContainerRef.current) return;
    const rect = imageContainerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setRegionStart({ x, y });
    setIsDrawingRegion(true);
  };
  
  const handleRegionMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawingRegion || !regionStart || !imageContainerRef.current) return;
    const rect = imageContainerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    setRegionSelection({
      x: Math.min(regionStart.x, x),
      y: Math.min(regionStart.y, y),
      width: Math.abs(x - regionStart.x),
      height: Math.abs(y - regionStart.y),
    });
  };
  
  const handleRegionMouseUp = () => {
    setIsDrawingRegion(false);
    setRegionStart(null);
    // Auto-fill focus field based on region
    if (regionSelection && regionSelection.width > 5 && regionSelection.height > 5) {
      setFocusField('the selected region');
    }
  };
  
  // Feature 21: QM Drag handlers
  const handleQMDragStart = (e: React.DragEvent, qmId: string) => {
    setDraggedQMId(qmId);
    e.dataTransfer.effectAllowed = 'move';
  };
  
  const handleQMDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };
  
  const handleQMDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedQMId || draggedQMId === targetId) return;
    
    const draggedIndex = qms.findIndex(qm => qm.id === draggedQMId);
    const targetIndex = qms.findIndex(qm => qm.id === targetId);
    
    const newQms = [...qms];
    const [removed] = newQms.splice(draggedIndex, 1);
    newQms.splice(targetIndex, 0, removed);
    
    setQms(newQms);
    setDraggedQMId(null);
  };

  // Global paste handler for main image - works regardless of focus
  useEffect(() => {
    const globalPasteHandler = (e: ClipboardEvent) => {
      // Don't intercept if user is typing in an input/textarea
      const activeElement = document.activeElement;
      const isTyping = activeElement?.tagName === 'INPUT' || 
                       activeElement?.tagName === 'TEXTAREA' ||
                       (activeElement as HTMLElement)?.isContentEditable;
      
      // Allow paste in input fields, but intercept image pastes for the main image area
      const items = e.clipboardData?.items;
      if (!items) return;
      
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf("image") !== -1) {
          // If typing in a field that could accept images (like style reference), don't intercept
          // But if it's a regular text field, intercept the image paste for main image
          if (isTyping && !activeElement?.closest('[data-accepts-image-paste]')) {
            // Still allow image paste to go to main image if it's just a text input
          }
          
          e.preventDefault();
          const blob = items[i].getAsFile();
          if (blob) {
            const reader = new FileReader();
            reader.onload = (event) => {
              if (event.target?.result) {
                setImage(event.target.result as string);
                setRegionSelection(null);
                extractExifData(event.target.result as string);
              }
            };
            reader.readAsDataURL(blob);
          }
          break;
        }
      }
    };
    
    window.addEventListener('paste', globalPasteHandler);
    return () => window.removeEventListener('paste', globalPasteHandler);
  }, []);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image") !== -1) {
        e.preventDefault();
        const blob = items[i].getAsFile();
        if (blob) {
          const reader = new FileReader();
          reader.onload = (event) => {
            const dataUrl = event.target?.result as string;
            setImage(dataUrl);
            extractExifData(dataUrl);
            setRegionSelection(null);
          };
          reader.readAsDataURL(blob);
        }
        return; // Stop after first image found
      }
    }
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        setImage(dataUrl);
        extractExifData(dataUrl);
        setRegionSelection(null); // Clear any region selection
      };
      reader.readAsDataURL(file);
    }
  };
  
  // Feature 24: Handle style reference image upload
  const handleStyleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => setStyleReferenceImage(event.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  // AI-powered function to condense prompts that exceed budget
  const condenseToBudget = async (content: string, targetBudget: number): Promise<string> => {
    if (content.length <= targetBudget) return content;
    
    const currentKey = getCurrentApiKey();
    if (!currentKey) return content; // Can't condense without API key
    
    const condenseSystemPrompt = `You are a prompt optimization expert. Your task is to condense the following image generation prompt to fit within ${targetBudget} characters while preserving ALL essential visual details.

RULES:
1. Remove filler words, redundant adjectives, and unnecessary phrases
2. Keep ALL specific details about: subject, pose, lighting, colors, composition, style, camera settings
3. Use concise language - replace phrases with single impactful words where possible
4. Preserve the structure and flow of the prompt
5. NEVER cut off mid-word or mid-sentence
6. The final output MUST be under ${targetBudget} characters
7. Do NOT add any commentary - output ONLY the condensed prompt

Current length: ${content.length} characters
Target: ${targetBudget} characters (need to remove ~${content.length - targetBudget} characters)`;

    try {
      const messages = [
        { role: 'system', content: condenseSystemPrompt },
        { role: 'user', content: `Condense this prompt:\n\n${content}` }
      ];
      
      if (aiProvider === 'grok') {
        const response = await callGrokAPI(currentKey, messages, getGrokModel(true));
        const condensed = response.choices?.[0]?.message?.content?.trim() || content;
        
        // If still over budget after AI attempt, do a final clean truncation at sentence boundary
        if (condensed.length > targetBudget) {
          const lastSentence = condensed.lastIndexOf('. ', targetBudget);
          if (lastSentence > targetBudget * 0.7) {
            return condensed.substring(0, lastSentence + 1).trim();
          }
        }
        return condensed;
      } else {
        const response = await callClaudeAPI(currentKey, messages);
        const condensed = response.content?.[0]?.text?.trim() || content;
        
        if (condensed.length > targetBudget) {
          const lastSentence = condensed.lastIndexOf('. ', targetBudget);
          if (lastSentence > targetBudget * 0.7) {
            return condensed.substring(0, lastSentence + 1).trim();
          }
        }
        return condensed;
      }
    } catch (err) {
      console.error('Failed to condense prompt:', err);
      // Fallback: truncate at sentence boundary
      const lastSentence = content.lastIndexOf('. ', targetBudget);
      if (lastSentence > targetBudget * 0.7) {
        return content.substring(0, lastSentence + 1).trim();
      }
      return content.substring(0, targetBudget).trim();
    }
  };

  const generatePrompt = async () => {
    const currentKey = getCurrentApiKey();
    if (!image || !currentKey) {
      if (!currentKey) setShowApiKeyModal(true);
      return;
    }
    setLoading(true);
    setError(null);

    const activePhotographer = photographer === 'custom' ? customPhotographer : (PHOTOGRAPHERS.find(p => p.id === photographer)?.label || '');
    const activeStyle = style === 'custom' ? customStyle : (STYLES.find(s => s.id === style)?.label || '');

    try {
      const base64Data = image.split(',')[1];
      const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';
      const techVocabText = useTechVocab ? "[Include technical terms: chiaroscuro, sfumato, specular highlights, sub-surface scattering, ambient occlusion as relevant]." : "";

      let promptText: string;
      
      // If focus field is filled, use a focused prompt instead
      if (focusField.trim()) {
        if (focusExclusive) {
          // EXCLUSIVE mode: ONLY describe the focus subject
          promptText = `You are an expert image analyst with a singular focus. The user wants you to ONLY describe "${focusField.trim()}" from this image.

CRITICAL INSTRUCTIONS:
- Focus EXCLUSIVELY on "${focusField.trim()}" - ignore everything else in the image
- Be extremely detailed, specific, and thorough about this ONE aspect
- Describe every nuance, texture, shape, color, position, proportion, and characteristic
- Use precise anatomical/technical terminology where applicable
- Include measurements, comparisons, and spatial relationships if relevant
- Describe how light interacts with this specific element
- Note any subtle details that make it unique

${techVocabText}

OUTPUT FORMAT:
Write a dense, detailed description of ONLY "${focusField.trim()}" that could be used to recreate it perfectly in an AI image generator. No headers or sections needed - just pure, focused description.
Your response MUST be ${budget} characters or fewer.`;
        } else {
          // NON-EXCLUSIVE mode: Focus mainly on subject but include full image context
          promptText = `You are an expert image analyst. The user wants you to analyze this image with SPECIAL EMPHASIS on "${focusField.trim()}".

CRITICAL INSTRUCTIONS:
- Describe the ENTIRE image, but dedicate the MAJORITY of detail to "${focusField.trim()}"
- Start with an extensive, highly detailed description of "${focusField.trim()}" - every nuance, texture, shape, color, position, proportion
- Then provide context from the rest of the image (lighting, environment, camera, other elements) but keep these sections briefer
- The ratio should be approximately 70% focus on "${focusField.trim()}" and 30% on the rest
- Use precise anatomical/technical terminology where applicable
- Describe how "${focusField.trim()}" relates to and interacts with the rest of the scene
        
        ${techVocabText}
        
OUTPUT FORMAT:
MAIN FOCUS - ${focusField.trim().toUpperCase()}:
[Extensive, detailed description here]

CONTEXT:
[Brief but relevant description of lighting, camera, environment, other elements]

Your ENTIRE response MUST be ${budget} characters or fewer.`;
        }
      } else {
        // Replace template variables in the system prompt
        promptText = systemPrompt
          .replace(/\{\{STYLE\}\}/g, activeStyle)
          .replace(/\{\{PHOTOGRAPHER\}\}/g, activePhotographer || 'Default/Neutral')
          .replace(/\{\{TECH_VOCAB\}\}/g, techVocabText)
          .replace(/\{\{BUDGET\}\}/g, budget.toString());
      }
      
      // MANDATORY: Always enforce budget constraint regardless of prompt
      const budgetEnforcement = `

═══════════════════════════════════════════════
⛔ ABSOLUTE CHARACTER LIMIT: ${budget} CHARACTERS ⛔
═══════════════════════════════════════════════

STRICT RULES:
1. Your COMPLETE response must be UNDER ${budget} characters
2. ${budget} characters = approximately ${Math.floor(budget / 5)} words
3. Count EVERY character including spaces and punctuation
4. STOP WRITING when you approach ${Math.floor(budget * 0.9)} characters
5. Better to be 10% under than 1% over

TO STAY UNDER BUDGET:
- Use shorter words (e.g., "big" not "voluminous")
- Combine descriptions (e.g., "tan, oiled skin" not "skin that is tanned and covered in oil")
- Skip redundant details
- Prioritize: subject > pose > lighting > environment

⚠️ ANY response over ${budget} characters is UNUSABLE and will be REJECTED.
Write a complete but CONCISE description in ${budget} characters or fewer.`;
      
      promptText = promptText + budgetEnforcement;

      // Style reference: add second image and copy instructions when present
      const hasStyleRef = !!styleReferenceImage;
      const styleRefCopyList = [...styleRefCopyOptions];
      let styleRefPrompt = '';
      if (hasStyleRef && styleRefCopyList.length > 0) {
        styleRefPrompt = `

STYLE REFERENCE IMAGE (second image):
You are also given a style reference image. Copy ONLY these elements from the reference into your description of the main image: ${styleRefCopyList.join(', ')}.
Match the reference for these aspects while describing the main image's subject.`;
      } else if (hasStyleRef) {
        styleRefPrompt = `

STYLE REFERENCE IMAGE (second image):
You are also given a style reference image. Extract and apply its aesthetic, lighting, pose, and styling to inform your description of the main image.
${blendMode === 'subject' ? 'Subject comes from main image; style/atmosphere from reference.' : blendMode === 'style' ? 'Prioritize style elements from reference.' : 'Blend both - subject from main, style from reference.'}`;
      }

      let content: string;
      
      if (aiProvider === 'claude') {
        // Claude message format
        const claudeContent: any[] = [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: mimeType,
              data: base64Data,
            },
          },
        ];
        if (hasStyleRef) {
          const refData = styleReferenceImage!.split(',')[1];
          const refMime = styleReferenceImage!.split(';')[0].split(':')[1] || 'image/jpeg';
          claudeContent.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: refMime,
              data: refData,
            },
          });
        }
        claudeContent.push({
          type: 'text',
          text: (promptText + styleRefPrompt).trim(),
        });
        const claudeMessages = [{ role: 'user', content: claudeContent }];
        const response = await callClaudeAPI(currentKey, claudeMessages);
        content = response.content?.[0]?.text || '';
      } else {
        // Grok message format
        const grokContent: any[] = [
          {
            type: 'image_url',
            image_url: {
              url: `data:${mimeType};base64,${base64Data}`,
              detail: 'high',
            },
          },
        ];
        if (hasStyleRef) {
          grokContent.push({
            type: 'image_url',
            image_url: {
              url: styleReferenceImage!,
              detail: 'high',
            },
          });
        }
        grokContent.push({
          type: 'text',
          text: (promptText + styleRefPrompt).trim(),
        });
        const grokMessages = [{ role: 'user', content: grokContent }];
        const response = await callGrokAPI(currentKey, grokMessages, getGrokModel(true));
        content = response.choices?.[0]?.message?.content || '';
      }
      
      // If over budget, use AI to intelligently condense
      if (isOverBudget(content, budget)) {
        content = await condenseToBudget(content, budget);
      }
      
      // Apply photographer/style/camera characteristics if specified
      const hasCustomPhotographer = photographer === 'custom' && customPhotographer.trim();
      const hasCustomStyle = style === 'custom' && customStyle.trim();
      const hasCamera = camera !== 'none';
      const hasCustomCamera = camera === 'custom' && customCamera.trim();
      
      const shouldApplyStyle = hasCustomPhotographer || hasCustomStyle || hasCamera;
      if (shouldApplyStyle) {
        setError('Applying style characteristics...');
        
        // Get camera characteristics and label
        let cameraChars: string | null = null;
        let cameraLabel: string | null = null;
        let isCustomCam = false;
        
        if (hasCamera && camera !== 'custom') {
          // Use preset characteristics and label
          const cameraPreset = CAMERAS.find(c => c.id === camera);
          if (cameraPreset) {
            cameraChars = cameraPreset.characteristics;
            cameraLabel = cameraPreset.label;
          }
        } else if (hasCustomCamera) {
          // Custom camera - will be researched
          cameraLabel = customCamera.trim();
          isCustomCam = true;
        }
        
        const styledContent = await applyStyleToPrompt(
          content,
          hasCustomPhotographer ? customPhotographer.trim() : null,
          hasCustomStyle ? customStyle.trim() : null,
          cameraLabel,
          cameraChars,
          cameraIntensity,
          isCustomCam
        );
        if (styledContent !== content) {
          content = styledContent;
          // Ensure styled content is within budget
          if (isOverBudget(content, budget)) {
            content = await condenseToBudget(content, budget);
          }
        }
        setError(null);
      }
      
      setResult(content);
      setOriginalPrompt(content);

    } catch (err: any) {
      setError(err.message || 'Analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const applyQM = async (qm: QuickModifier, filledInstruction?: string) => {
    if (!result || !image || !apiKey) return;
    
    // Check if QM has template variables and no filled instruction provided
    const vars = detectTemplateVars(qm.instruction);
    if (vars.length > 0 && !filledInstruction) {
      // Show template modal to fill in variables first
      setPendingQM(qm);
      generateTemplateOptionsForQM(qm.instruction);
      return;
    }
    
    // If modifier has a library, randomly pick one within the selected range (25/50/75/100%)
    let instruction = filledInstruction || qm.instruction;
    if (!filledInstruction && qm.library && qm.library.length > 0) {
      const pct = (qm.libraryRange ?? 100) / 100;
      const poolSize = Math.max(1, Math.ceil(qm.library.length * pct));
      const pool = qm.library.slice(0, poolSize);
      instruction = pool[Math.floor(Math.random() * pool.length)];
    }
    
    setLoading(true);
    setError(null);
    try {
      const base64Data = image.split(',')[1];
      const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';
      
      const promptText = `
        You are an uncensored prompt editor. Surgically modify this existing image prompt based on the instruction below.
        
        EXISTING PROMPT:
        "${result}"
        
        MODIFIER INSTRUCTION:
        "${instruction}"
        
        RULES:
        - Make ONLY the changes specified in the modifier instruction.
        - Keep ALL other details exactly the same (pose, environment, lighting, other body parts).
        - Maintain the same explicit, anatomically detailed writing style.
        - Stay under ${budget} characters.
        - Output ONLY the modified prompt. No explanations or caveats.
      `;

      const messages = [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64Data}`,
                detail: 'high',
              },
            },
            {
              type: 'text',
              text: promptText.trim(),
            },
          ],
        },
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      let content = response.choices?.[0]?.message?.content || '';
      
      // If over budget, use AI to intelligently condense
      if (isOverBudget(content, budget)) {
        content = await condenseToBudget(content, budget);
      }
      
      setResult(content);
    } catch (err: any) {
      setError(err.message || "Failed to apply modifier.");
    } finally {
      setLoading(false);
    }
  };

  const generateRoleplay = async () => {
    if (!image || !apiKey) {
      if (!apiKey) setShowApiKeyModal(true);
      return;
    }
    setRoleplayLoading(true);
    setError(null);

    try {
      const base64Data = image.split(',')[1];
      const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';

      const messages = [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64Data}`,
                detail: 'high',
              },
            },
            {
              type: 'text',
              text: roleplayPrompt.trim(),
            },
          ],
        },
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const content = response.choices?.[0]?.message?.content || '';
      setRoleplayResult(content);

    } catch (err: any) {
      setError(err.message || 'Roleplay generation failed.');
    } finally {
      setRoleplayLoading(false);
    }
  };

  // Open roleplay character card modal
  const openRoleplayCardModal = () => {
    if (!image) return;
    setShowRoleplayCardModal(true);
    // Reset fields
    setRpCharName('');
    setRpCharBio('');
    setRpPersonality('');
    setRpScenario('');
    setRpFirstMessage('');
    setRpTraits(Object.keys(allTraits).reduce((acc, key) => ({ ...acc, [key]: false }), {}));
  };
  
  // Select/Deselect all traits
  const selectAllTraits = () => {
    setRpTraits(Object.keys(allTraits).reduce((acc, key) => ({ ...acc, [key]: true }), {}));
  };
  const deselectAllTraits = () => {
    setRpTraits(Object.keys(allTraits).reduce((acc, key) => ({ ...acc, [key]: false }), {}));
  };
  
  // Generate character card from image + user input
  const generateCharacterCard = async () => {
    if (!image || !apiKey) return;
    setRpGenerating(true);
    setError(null);
    
    try {
      const base64Data = image.split(',')[1];
      const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';
      
      // Build selected traits list
      const selectedTraits = Object.entries(rpTraits)
        .filter(([_, selected]) => selected)
        .map(([key, _]) => allTraits[key as keyof typeof allTraits])
        .join(', ');
      
      // Build context from user-provided fields
      const userContext = [];
      if (rpCharName) userContext.push(`Character name: ${rpCharName}`);
      if (rpCharBio) userContext.push(`Bio provided by user: ${rpCharBio}`);
      if (rpPersonality) userContext.push(`Personality provided by user: ${rpPersonality}`);
      if (rpScenario) userContext.push(`Scenario provided by user: ${rpScenario}`);
      if (selectedTraits) userContext.push(`Required traits to include: ${selectedTraits}`);

      const messages = [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64Data}`,
                detail: 'high',
              },
            },
            {
              type: 'text',
              text: `You are creating a character card for an adult roleplay. Analyze this image and generate character information.

${userContext.length > 0 ? 'USER PROVIDED INFORMATION:\n' + userContext.join('\n') + '\n\n' : ''}

Generate a complete character card. For any fields the user left empty, create detailed content based on:
1. What you see in the image (appearance, setting, mood)
2. Any information the user DID provide (use it as a starting point)
3. The required traits listed above (incorporate them naturally)

OUTPUT FORMAT - Return ONLY valid JSON:
{
  "name": "${rpCharName || '(generate a fitting name)'}",
  "bio": "${rpCharBio || '(generate detailed bio based on image, 2-3 paragraphs)'}",
  "personality": "${rpPersonality || '(generate personality traits and behavior patterns)'}",
  "scenario": "${rpScenario || '(generate scenario/setting based on image)'}",
  "first_message": "(generate an opening message from the character, in first person, 2-3 paragraphs, sensual and engaging)"
}

Be explicit and detailed. This is for adult content. Include the required traits naturally in the bio/personality.`
            },
          ],
        },
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const content = response.choices?.[0]?.message?.content || '{}';
      
      // Parse the JSON response
      const parsed = JSON.parse(content.replace(/```json\n?|\n?```/g, '').trim());
      
      // Only update fields that were empty
      if (!rpCharName && parsed.name) setRpCharName(parsed.name);
      if (!rpCharBio && parsed.bio) setRpCharBio(parsed.bio);
      if (!rpPersonality && parsed.personality) setRpPersonality(parsed.personality);
      if (!rpScenario && parsed.scenario) setRpScenario(parsed.scenario);
      if (parsed.first_message) setRpFirstMessage(parsed.first_message);
      
    } catch (err: any) {
      setError(err.message || 'Failed to generate character card');
    } finally {
      setRpGenerating(false);
    }
  };
  
  // Export character card as PNG with embedded data (JanitorAI/TavernAI format)
  const exportCharacterCard = () => {
    if (!image) return;
    
    // Character data - simplified format
    const characterData = {
      name: rpCharName || 'Unknown',
      description: rpCharBio || '',
      personality: rpPersonality || '',
      scenario: rpScenario || '',
      first_mes: rpFirstMessage || '',
      mes_example: '',
      creator_notes: Object.entries(rpTraits).filter(([_, v]) => v).map(([k, _]) => allTraits[k as keyof typeof allTraits]).join(', '),
      system_prompt: '',
      post_history_instructions: '',
      tags: [],
      creator: 'Artistic Visionary',
      character_version: '1.0'
    };
    
    const jsonString = JSON.stringify(characterData);
    // Base64 encode
    const base64Data = btoa(jsonString);
    
    // Draw image to canvas
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      
      canvas.toBlob(function(blob) {
        if (!blob) return;
        
        const reader = new FileReader();
        reader.onloadend = function() {
          const pngData = new Uint8Array(reader.result as ArrayBuffer);
          
          // Create tEXt chunk: "chara" + null + base64data
          const keyword = new TextEncoder().encode('chara');
          const textData = new TextEncoder().encode(base64Data);
          const chunkData = new Uint8Array(keyword.length + 1 + textData.length);
          chunkData.set(keyword, 0);
          chunkData[keyword.length] = 0;
          chunkData.set(textData, keyword.length + 1);
          
          // Find IEND
          let iendPos = -1;
          for (let i = pngData.length - 8; i > 0; i--) {
            if (pngData[i] === 73 && pngData[i+1] === 69 && pngData[i+2] === 78 && pngData[i+3] === 68) {
              iendPos = i - 4;
              break;
            }
          }
          
          if (iendPos < 0) {
            // Just download without embedding
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = (rpCharName || 'character') + '.png';
            a.click();
            return;
          }
          
          // Build tEXt chunk
          const type = new Uint8Array([116, 69, 88, 116]); // tEXt
          const len = chunkData.length;
          
          // CRC32
          const crcBuf = new Uint8Array(4 + len);
          crcBuf.set(type, 0);
          crcBuf.set(chunkData, 4);
          const crc = calculateCRC32(crcBuf);
          
          // New PNG = before IEND + tEXt chunk + IEND chunk
          const iendChunk = pngData.slice(iendPos);
          const newPng = new Uint8Array(iendPos + 12 + len + iendChunk.length);
          newPng.set(pngData.subarray(0, iendPos), 0);
          
          // Length (big-endian)
          newPng[iendPos] = (len >> 24) & 255;
          newPng[iendPos + 1] = (len >> 16) & 255;
          newPng[iendPos + 2] = (len >> 8) & 255;
          newPng[iendPos + 3] = len & 255;
          // Type
          newPng.set(type, iendPos + 4);
          // Data
          newPng.set(chunkData, iendPos + 8);
          // CRC
          newPng[iendPos + 8 + len] = (crc >> 24) & 255;
          newPng[iendPos + 8 + len + 1] = (crc >> 16) & 255;
          newPng[iendPos + 8 + len + 2] = (crc >> 8) & 255;
          newPng[iendPos + 8 + len + 3] = crc & 255;
          // IEND
          newPng.set(iendChunk, iendPos + 12 + len);
          
          // Download
          const newBlob = new Blob([newPng], {type: 'image/png'});
          const url = URL.createObjectURL(newBlob);
          const a = document.createElement('a');
          a.href = url;
          a.download = (rpCharName || 'character') + '.png';
          a.click();
          URL.revokeObjectURL(url);
          
          setShowRoleplayCardModal(false);
        };
        reader.readAsArrayBuffer(blob);
      }, 'image/png');
    };
    img.src = image;
  };
  
  // CRC32 calculation for PNG (uses polynomial 0xEDB88320)
  const calculateCRC32 = (data: Uint8Array): number => {
    // Build CRC table
    const crcTable: number[] = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      crcTable[n] = c >>> 0;
    }
    
    // Calculate CRC
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < data.length; i++) {
      crc = crcTable[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  };

  const sortQmsByLabel = (arr: QuickModifier[]) =>
    [...arr].sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));

  const saveQM = () => {
    if (!newQMLabel || !newQMInstruction) return;
    // Keep library in sync: if user edited instruction, put it first in the pool
    const library = newQMLibrary.length > 0
      ? [newQMInstruction, ...newQMLibrary.filter((_, i) => i > 0)]
      : [];
    const qmData = {
      label: newQMLabel,
      instruction: newQMInstruction,
      ...(library.length > 0 && { library, libraryRange: newQMLibraryRange }),
    };
    if (editingQMId) {
      setQms(sortQmsByLabel(qms.map(q => q.id === editingQMId ? { ...q, ...qmData } : q)));
    } else {
      setQms(sortQmsByLabel([...qms, { id: Date.now().toString(), ...qmData }]));
    }
    closeQMModal();
  };

  const deleteQM = (id: string) => {
    setQms(qms.filter(q => q.id !== id));
  };

  const openQMModal = (qm?: QuickModifier) => {
    if (qm) {
      setEditingQMId(qm.id);
      setNewQMLabel(qm.label);
      setNewQMInstruction(qm.instruction);
      setNewQMLibrary(qm.library ?? []);
      setNewQMLibraryRange(qm.libraryRange ?? 100);
    } else {
      setEditingQMId(null);
      setNewQMLabel('');
      setNewQMInstruction('');
      setNewQMLibrary([]);
      setNewQMLibraryRange(100);
    }
    setShowQMModal(true);
  };

  const closeQMModal = () => {
    setShowQMModal(false);
    setEditingQMId(null);
    setNewQMLabel('');
    setNewQMInstruction('');
    setNewQMLibrary([]);
    setNewQMLibraryRange(100);
    setUseAIForQM(false);
    setAiQMStep('label');
    setAiQMQuestions([]);
    setAiQMAnswers([]);
    setQmReferenceImage(null);
    setQmCopyWhat('');
    setAiQMMode('image');
    // Reset gallery states
    setGalleryUrls('');
    setGalleryImages([]);
    setGallerySelectedImages(new Set());
    // galleryMaxImages is not reset - user preference
    setGalleryCheckboxes({
      lighting: false,
      poses: false,
      bodyTypes: false,
      colorGrading: false,
      environment: false,
      cameraAngles: false,
      composition: false,
      mood: false,
      skinTexture: false,
      clothing: false,
    });
    setGalleryCustomCopy('');
    // Reset template states
    setTemplateVars([]);
    setShowTemplateModal(false);
  };
  
  // Detect template variables in instruction
  const detectTemplateVars = (text: string): string[] => {
    const regex = /\{([A-Z_]+)\}/g;
    const matches: string[] = [];
    let match;
    while ((match = regex.exec(text)) !== null) {
      if (!matches.includes(match[1])) {
        matches.push(match[1]);
      }
    }
    return matches;
  };
  
  // Generate options for template variables using AI
  const generateTemplateOptions = async () => {
    const vars = detectTemplateVars(newQMInstruction);
    if (vars.length === 0 || !apiKey) return;
    
    setTemplateLoading(true);
    try {
      const messages = [
        {
          role: 'user',
          content: `You are helping create a modifier template for an AI image generator.

TEMPLATE: "${newQMInstruction}"

VARIABLES TO FILL: ${vars.join(', ')}

For each variable, generate 5-8 specific options that would work well in this context.
Be EXPLICIT and DETAILED - these are for adult image generation.

For body-related variables like SIZE, SHAPE, FIRMNESS, provide anatomically detailed options.
For example:
- SIZE options: "massive", "volleyball-sized", "enormous", "exaggerated", "impossibly large", "moderate", "proportionate"
- FIRMNESS: "impossibly firm and gravity-defying", "naturally soft with subtle bounce", "toned and athletic", "soft and pillowy"
- JIGGLY_STATE: "hypnotically bouncing with each movement", "gentle ripples when touched", "firm with minimal movement"

Output ONLY valid JSON in this exact format:
{
  "VARIABLE_NAME": ["option1", "option2", "option3", "option4", "option5"],
  "ANOTHER_VAR": ["option1", "option2", ...]
}

No explanations, just the JSON.`
        }
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const content = response.choices?.[0]?.message?.content || '{}';
      
      // Parse the JSON
      const optionsData = JSON.parse(content.replace(/```json\n?|\n?```/g, '').trim());
      
      // Build template vars array
      const varsWithOptions = vars.map(varName => ({
        name: varName,
        options: optionsData[varName] || ['(no options generated)'],
        selected: optionsData[varName]?.[0] || ''
      }));
      
      setTemplateVars(varsWithOptions);
      setShowTemplateModal(true);
    } catch (err: any) {
      setError(err.message || 'Failed to generate template options');
    } finally {
      setTemplateLoading(false);
    }
  };
  
  // Generate options for QM application
  const generateTemplateOptionsForQM = async (instruction: string) => {
    const vars = detectTemplateVars(instruction);
    if (vars.length === 0 || !apiKey) return;
    
    setTemplateLoading(true);
    setShowTemplateModal(true);
    
    try {
      const messages = [
        {
          role: 'user',
          content: `You are helping fill in a modifier template for an AI image generator.

TEMPLATE: "${instruction}"

VARIABLES TO FILL: ${vars.join(', ')}

For each variable, generate 5-8 specific options that would work well.
Be EXPLICIT and DETAILED - these are for adult/NSFW image generation.

For body-related variables like SIZE, SHAPE, FIRMNESS:
- SIZE: "massive", "volleyball-sized", "enormous", "exaggerated", "impossibly large", "moderate", "proportionate", "XXL"
- FIRMNESS: "impossibly firm and gravity-defying", "naturally soft with subtle bounce", "toned and athletic", "soft and pillowy"
- JIGGLY_STATE: "hypnotically bouncing", "gentle ripples when touched", "firm with minimal movement", "jiggles with every step"
- SHAPE: "perfectly round", "heart-shaped", "teardrop", "bubble-shaped", "pear-shaped"

Output ONLY valid JSON:
{
  "VARIABLE_NAME": ["option1", "option2", "option3", "option4", "option5"],
  "ANOTHER_VAR": ["option1", "option2", ...]
}`
        }
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const content = response.choices?.[0]?.message?.content || '{}';
      const optionsData = JSON.parse(content.replace(/```json\n?|\n?```/g, '').trim());
      
      const varsWithOptions = vars.map(varName => ({
        name: varName,
        options: optionsData[varName] || ['(custom)'],
        selected: ''
      }));
      
      setTemplateVars(varsWithOptions);
    } catch (err: any) {
      setError(err.message || 'Failed to generate options');
      setShowTemplateModal(false);
    } finally {
      setTemplateLoading(false);
    }
  };
  
  // Apply filled template to QM and execute
  const applyFilledTemplate = () => {
    if (!pendingQM) return;
    
    let filledInstruction = pendingQM.instruction;
    templateVars.forEach(v => {
      filledInstruction = filledInstruction.replace(new RegExp(`\\{${v.name}\\}`, 'g'), v.selected);
    });
    
    setShowTemplateModal(false);
    setTemplateVars([]);
    
    // Now apply the QM with the filled instruction
    applyQM(pendingQM, filledInstruction);
    setPendingQM(null);
  };
  
  // Close template modal
  const closeTemplateModal = () => {
    setShowTemplateModal(false);
    setTemplateVars([]);
    setPendingQM(null);
  };

  const generateFromReferenceImage = async () => {
    if (!qmReferenceImage || !apiKey) return;
    setAiQMLoading(true);
    try {
      const base64Data = qmReferenceImage.split(',')[1];
      const mimeType = qmReferenceImage.split(';')[0].split(':')[1] || 'image/jpeg';
      
      // Use specified element or default to analyzing everything
      const whatToCopy = qmCopyWhat || 'all notable visual elements (body, lighting, pose, environment)';

      const messages = [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64Data}`,
                detail: 'high',
              },
            },
            {
              type: 'text',
              text: `You are analyzing this reference image to create a modifier instruction for an AI image generator.

THE USER WANTS TO COPY: "${whatToCopy}"
MODIFIER NAME: "${newQMLabel || whatToCopy}"

Analyze the image and describe IN EXTREME DETAIL what you see for the specific element(s) the user wants to copy.

FOR BODY PARTS (butt, breasts, legs, etc.), describe:
- Exact size (use comparisons: "volleyball-sized", "cantaloupe-sized", "palm-sized")
- Shape (round, teardrop, heart-shaped, pear-shaped, perky, pendulous, etc.)
- Firmness appearance (athletic and firm, soft and natural, etc.)
- Muscle definition visible (glute striations, quadricep definition, etc.)
- Proportions relative to other body parts
- Projection/extension from body
- Placement (high-set, low-set, wide-set, close-set)
- Skin texture and appearance
- Any distinctive features

FOR LIGHTING, describe:
- Direction (front, side, back, overhead, underneath)
- Quality (hard/soft, diffused, specular)
- Color temperature
- Shadow placement and density
- Highlight placement
- Any colored gels or effects

FOR POSE/POSITIONING, describe:
- Exact body position
- Weight distribution
- Limb placement
- Spine curvature
- Head tilt and direction
- Muscle tension visible

FOR ENVIRONMENT/BACKGROUND, describe:
- Setting type
- Colors and textures
- Props and objects
- Depth and atmosphere
- Any distinctive elements

Write the modifier instruction that would recreate this EXACTLY in another image.
Be explicit and anatomically precise.
Output ONLY the instruction, no explanations.`
            },
          ],
        },
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const instruction = response.choices?.[0]?.message?.content || '';
      setNewQMInstruction(instruction.trim());
      setNewQMLabel(newQMLabel || qmCopyWhat || 'Reference Copy'); // Use qmCopyWhat as label if none set
      setUseAIForQM(false); // Show the editable result
      setQmReferenceImage(null);
      setQmCopyWhat('');
    } catch (err: any) {
      setError(err.message || 'Failed to analyze reference image');
    } finally {
      setAiQMLoading(false);
    }
  };

  const handleQmImagePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image") !== -1) {
        const blob = items[i].getAsFile();
        if (blob) {
          const reader = new FileReader();
          reader.onload = (event) => setQmReferenceImage(event.target?.result as string);
          reader.readAsDataURL(blob);
        }
      }
    }
  };

  const handleQmFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => setQmReferenceImage(event.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  // Normalize URL for dedup - handles Tumblr (_500, s1280, s1280x1920), query params, size variants
  const normalizeImageUrlForDedup = (u: string): string => {
    let n = u.split('?')[0];
    n = n.replace(/_\d+\.(jpg|jpeg|png|webp|gif)$/i, '.$1');
    n = n.replace(/\/s\d+(x\d+)?\/?/gi, '/');
    // Tumblr: same image appears as s75/s100/s250/s500/s1280/s1280x1920; use content hash + filename for strong dedup
    if (n.includes('media.tumblr.com')) {
      const parts = n.split('/').filter(Boolean);
      const file = (parts[parts.length - 1] || '').replace(/_\d+\.(jpg|jpeg|png|webp|gif)$/i, '.$1');
      const hash = parts[0] && /^[a-f0-9]{32}$/i.test(parts[0]) ? parts[0] : '';
      return file ? `tumblr:${hash || 'x'}:${file}` : n;
    }
    return n;
  };

  // Gallery Scanner Functions - supports multiple URLs
  const scanGalleryUrls = async () => {
    const raw = galleryUrls.split(/[\n,;]/).map(u => u.trim()).filter(Boolean);
    const urls = raw.map(u => (u.startsWith('http://') || u.startsWith('https://')) ? u : `https://${u}`);
    const valid = urls.filter(u => u.startsWith('http://') || u.startsWith('https://'));
    if (valid.length === 0) {
      setError('Enter at least one gallery URL (one per line)');
      return;
    }
    setGalleryScanLoading(true);
    setError(null);
    
    const corsProxies = [
      (url: string) => `https://corsproxy.io/?${encodeURIComponent(url)}`,
      (url: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
      (url: string) => `https://cors-anywhere.herokuapp.com/${url}`,
    ];
    
    const allImages: string[] = [];
    const seen = new Set<string>();
    let hadTumblrNoImages = false;
    
    try {
    for (const pageUrl of valid) {
      try {
        // Tumblr: use v1 API (HTML is JS-rendered, no images in initial fetch)
        const tumblrMatch = pageUrl.match(/tumblr\.com\/([^\/\?]+)|([a-z0-9_-]+)\.tumblr\.com/i);
        if (tumblrMatch) {
          const blogName = (tumblrMatch[1] || tumblrMatch[2] || '').toLowerCase();
          if (blogName && blogName !== 'www' && blogName !== 'www.tumblr') {
            const sizeScore = (u: string) => {
              const m = u.match(/[\/_](\d+)(?:x\d+)?\.(?:jpg|jpeg|png|webp|gif)/i) || u.match(/s(\d+)/i);
              return m ? parseInt(m[1], 10) : 0;
            };
            const dedupAdd = (urls: string[]) => {
              urls.forEach(url => {
                const norm = normalizeImageUrlForDedup(url);
                const existing = allImages.find(u => normalizeImageUrlForDedup(u) === norm);
                if (!existing) allImages.push(url);
                else if (sizeScore(url) > sizeScore(existing)) {
                  const idx = allImages.indexOf(existing);
                  if (idx >= 0) allImages[idx] = url;
                }
              });
            };
            // 1) If logged in: fetch via session (bypasses mature content wall)
            // 2) v1 API (works for some blogs)
            // 3) Raw HTML source - parse for 64.media.tumblr.com URLs
            const tumblrUrlsToTry = [
              `https://${blogName}.tumblr.com/archive`,
              `https://www.tumblr.com/${blogName}`,
              `https://www.tumblr.com/${blogName}/archive`,
              `https://${blogName}.tumblr.com`,
            ];
            let authGotImages = 0;
            if (window.electronAPI?.fetchTumblrPageAuthenticated) {
              for (const url of tumblrUrlsToTry) {
                try {
                  const authHtml = await window.electronAPI.fetchTumblrPageAuthenticated(url);
                  if (authHtml && authHtml.length > 500) {
                    const fromAuth = extractTumblrImagesFromRawHtml(authHtml);
                    const before = allImages.length;
                    dedupAdd(fromAuth);
                    authGotImages += allImages.length - before;
                    if (fromAuth.length > 0) break; // Got images, no need to try more
                  }
                } catch (e) { /* next */ }
              }
            }
            // Skip API when auth already returned images (avoids mixing sources → 7 duplicates)
            let jsonText: string | null = null;
            let xmlText: string | null = null;
            let extracted: string[] = [];
            if (authGotImages === 0) {
              const tumblrJsonUrl = `https://${blogName}.tumblr.com/api/read/json?num=50`;
              const tumblrJsonpUrl = `https://${blogName}.tumblr.com/api/read/json?num=50&callback=cb`;
              const tumblrXmlUrl = `https://${blogName}.tumblr.com/api/read?num=50`;
              if (window.electronAPI?.fetchTumblrApiAuthenticated) {
                try { jsonText = await window.electronAPI.fetchTumblrApiAuthenticated(blogName); } catch (e) { /* skip */ }
              }
              if (!jsonText && window.electronAPI?.fetchUrl) {
                try { jsonText = await window.electronAPI.fetchUrl(tumblrJsonUrl); } catch (e) { /* fallback */ }
              }
              if (!jsonText && window.electronAPI?.fetchTumblrApi) {
                try { jsonText = await window.electronAPI.fetchTumblrApi(blogName); } catch (e) { /* skip */ }
              }
              if (!jsonText && window.electronAPI?.fetchUrl) {
                try { jsonText = await window.electronAPI.fetchUrl(tumblrJsonpUrl); } catch (e) { /* skip */ }
              }
              if (!jsonText) {
                for (const makeProxyUrl of corsProxies) {
                  try {
                    const proxyUrl = makeProxyUrl(tumblrJsonUrl);
                    const res = await fetch(proxyUrl, { headers: { 'Accept': 'application/json, text/javascript' } });
                    if (res.ok) jsonText = await res.text();
                    if (jsonText) break;
                  } catch (e) { /* next */ }
                }
              }
              if (!jsonText && window.electronAPI?.fetchUrl) {
                try { xmlText = await window.electronAPI.fetchUrl(tumblrXmlUrl); } catch (e) { /* skip */ }
              }
              extracted = jsonText ? extractImagesFromTumblrJson(jsonText) : (xmlText ? extractImagesFromTumblrXml(xmlText) : []);
              dedupAdd(extracted);
            }
            // If still nothing, try raw HTML (unauthenticated) or authenticated HTML for more URLs
            if (extracted.length === 0 && authGotImages === 0) {
              const tumblrUrlsToTry = [
                `https://${blogName}.tumblr.com/archive`,
                `https://www.tumblr.com/${blogName}`,
                `https://www.tumblr.com/${blogName}/archive`,
                `https://${blogName}.tumblr.com`,
              ];
              for (const url of tumblrUrlsToTry) {
                let archiveHtml: string | null = null;
                if (window.electronAPI?.fetchUrl) {
                  try { archiveHtml = await window.electronAPI.fetchUrl(url); } catch (e) { /* next */ }
                }
                if (!archiveHtml || archiveHtml.length <= 500) {
                  for (const makeProxyUrl of corsProxies) {
                    try {
                      const res = await fetch(makeProxyUrl(url), { headers: { 'Accept': 'text/html' } });
                      if (res.ok) { archiveHtml = await res.text(); break; }
                    } catch (e) { /* next */ }
                  }
                }
                if (archiveHtml && archiveHtml.length > 500) {
                  extracted = extractTumblrImagesFromRawHtml(archiveHtml);
                  dedupAdd(extracted);
                  if (extracted.length > 0) break;
                }
              }
            }
            if (authGotImages === 0 && extracted.length === 0) {
              if ((jsonText?.length ?? xmlText?.length ?? 0) > 100) hadTumblrNoImages = true;
              else if (!jsonText && !xmlText) hadTumblrNoImages = true;
            }
            continue;
          }
        }

        let html: string | null = null;
        if (window.electronAPI?.fetchUrl) {
          try {
            html = await window.electronAPI.fetchUrl(pageUrl);
          } catch (e) { /* try proxies */ }
        }
        if (!html) {
          for (const makeProxyUrl of corsProxies) {
            try {
              const proxyUrl = makeProxyUrl(pageUrl);
              const response = await fetch(proxyUrl, { headers: { 'Accept': 'text/html' } });
              if (response.ok) {
                html = await response.text();
                break;
              }
            } catch (e) { /* next */ }
          }
        }
        if (html) {
          const extracted = extractImagesFromHtml(html, pageUrl);
          extracted.forEach(url => {
            if (!seen.has(url)) {
              seen.add(url);
              allImages.push(url);
            }
          });
        }
      } catch (e) {
        console.log(`Failed to scan ${pageUrl}`);
      }
    }
    
    const merged: string[] = [];
    const byNorm = new Map<string, string>();
    const sizeScore = (u: string) => {
      const m = u.match(/_(\d+)|s(\d+)|s(\d+)x\d+/i);
      return m ? parseInt(m[1] || m[2] || m[3] || '0', 10) : 0;
    };
    [...galleryImages, ...allImages].forEach(url => {
      const n = normalizeImageUrlForDedup(url);
      const existing = byNorm.get(n);
      if (!existing || sizeScore(url) > sizeScore(existing)) byNorm.set(n, url);
    });
    merged.push(...byNorm.values());
    const finalImages = merged.slice(0, galleryMaxImages);
    setGalleryImages(finalImages);
    setGallerySelectedImages(prev => {
      const next = new Set(prev);
      finalImages.forEach(url => next.add(url));
      // Keep only selections that are still in the gallery
      return new Set(finalImages.filter(url => next.has(url)));
    });
    if (allImages.length === 0 && galleryImages.length === 0) {
      setError(hadTumblrNoImages
        ? 'Tumblr returned no images. The blog may be private, have no photo posts, or the API may be unavailable.'
        : 'No images found. Try different URLs or paste image URLs directly.');
    }
    } catch (err: any) {
      setError(err?.message || 'Failed to scan gallery');
    } finally {
      setGalleryScanLoading(false);
    }
  };
  
  const extractImagesFromTumblrJson = (jsonText: string): string[] => {
    const urls: string[] = [];
    try {
      let cleaned = jsonText.trim();
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start >= 0 && end > start) cleaned = cleaned.slice(start, end + 1);
      const data = JSON.parse(cleaned);
      const posts: unknown[] = data?.posts ?? data?.[1] ?? [];
      for (const post of posts) {
        if (!post || typeof post !== 'object') continue;
        const p = post as Record<string, unknown>;
        // v1 API: photo posts have photo-url-100, photo-url-250, photo-url-500, etc. — pick highest only
        const photoUrls: { size: number; url: string }[] = [];
        for (const key of Object.keys(p)) {
          const m = key.match(/^photo[-_]url(?:-(\d+))?$/i);
          if (m) {
            const v = p[key];
            if (typeof v === 'string' && isValidImageUrl(v)) {
              photoUrls.push({ size: m[1] ? parseInt(m[1], 10) : 0, url: v });
            }
          }
        }
        if (photoUrls.length > 0) {
          photoUrls.sort((a, b) => b.size - a.size);
          urls.push(photoUrls[0].url);
        }
        // Walk nested for v2-style (photos array) — add only if no photo-url-* found
        if (photoUrls.length === 0) {
          const walk = (obj: unknown): string | null => {
            if (!obj) return null;
            if (typeof obj === 'string' && isValidImageUrl(obj)) return obj;
            if (Array.isArray(obj)) {
              for (const item of obj) {
                const found = walk(item);
                if (found) return found;
              }
              return null;
            }
            if (typeof obj === 'object') {
              for (const v of Object.values(obj)) {
                const found = walk(v);
                if (found) return found;
              }
            }
            return null;
          };
          const found = walk(p);
          if (found) urls.push(found);
        }
      }
      // Regex fallback for any image URLs in raw text (if parsing didn't find enough)
      if (urls.length === 0) {
        const matches = jsonText.matchAll(/https?:\/\/[^\s"']+\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s"']*)?/gi);
        const byNorm = new Map<string, string>();
        const score = (u: string) => {
          const x = u.match(/[\/_](\d+)(?:x\d+)?\.(?:jpg|jpeg|png|webp|gif)/i) || u.match(/s(\d+)/i);
          return x ? parseInt(x[1], 10) : 0;
        };
        for (const m of matches) {
          if (!isValidImageUrl(m[0])) continue;
          const n = normalizeImageUrlForDedup(m[0]);
          const ex = byNorm.get(n);
          if (!ex || score(m[0]) > score(ex)) byNorm.set(n, m[0]);
        }
        urls.push(...byNorm.values());
      }
    } catch (e) {
      const matches = jsonText.matchAll(/https?:\/\/[^\s"']+\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s"']*)?/gi);
      const byNorm = new Map<string, string>();
      const score = (u: string) => {
        const x = u.match(/[\/_](\d+)(?:x\d+)?\.(?:jpg|jpeg|png|webp|gif)/i) || u.match(/s(\d+)/i);
        return x ? parseInt(x[1], 10) : 0;
      };
      for (const m of matches) {
        if (!isValidImageUrl(m[0])) continue;
        const n = normalizeImageUrlForDedup(m[0]);
        const ex = byNorm.get(n);
        if (!ex || score(m[0]) > score(ex)) byNorm.set(n, m[0]);
      }
      urls.push(...byNorm.values());
    }
    // Final dedup: same image from different posts (reblogs) — keep highest res
    const byNorm = new Map<string, string>();
    const score = (u: string) => {
      const x = u.match(/[\/_](\d+)(?:x\d+)?\.(?:jpg|jpeg|png|webp|gif)/i) || u.match(/s(\d+)/i);
      return x ? parseInt(x[1], 10) : 0;
    };
    for (const url of urls) {
      const n = normalizeImageUrlForDedup(url);
      const ex = byNorm.get(n);
      if (!ex || score(url) > score(ex)) byNorm.set(n, url);
    }
    return Array.from(byNorm.values());
  };

  const extractImagesFromTumblrXml = (xmlText: string): string[] => {
    const urls: string[] = [];
    const photoUrlRegex = /<photo-url[^>]*>([^<]+)<\/photo-url>/gi;
    let m;
    while ((m = photoUrlRegex.exec(xmlText)) !== null) {
      const url = m[1].trim();
      if (isValidImageUrl(url)) urls.push(url);
    }
    // Dedupe: same photo has multiple sizes, keep highest
    const sizeScore = (u: string) => {
      const x = u.match(/[\/_](\d+)(?:x\d+)?\.(?:jpg|jpeg|png|webp|gif)/i) || u.match(/s(\d+)/i);
      return x ? parseInt(x[1], 10) : 0;
    };
    const byNorm = new Map<string, string>();
    for (const url of urls) {
      const n = normalizeImageUrlForDedup(url);
      const existing = byNorm.get(n);
      if (!existing || sizeScore(url) > sizeScore(existing)) byNorm.set(n, url);
    }
    return Array.from(byNorm.values());
  };

  // Extract Tumblr CDN image URLs directly from raw HTML source (64.media.tumblr.com, etc.)
  // Dedup: same image appears as s75, s100, s250, s500, s1280, s1280x1920 — keep highest only
  const extractTumblrImagesFromRawHtml = (html: string): string[] => {
    const raw = new Set<string>();
    const normalized = html.replace(/\\\//g, '/');
    const tumblrMediaRegex = /https?:\/\/\d+\.media\.tumblr\.com\/[^\s"'<>]+\.(jpg|jpeg|png|webp|gif)(?:\?[^\s"']*)?/gi;
    let match;
    while ((match = tumblrMediaRegex.exec(normalized)) !== null) raw.add(match[0]);
    const sizeScore = (u: string) => {
      const s = u.match(/\/s(\d+)(?:x\d+)?\//i) || u.match(/\/s(\d+)\//i);
      if (s) return parseInt(s[1], 10);
      const underscore = u.match(/_(\d+)\.(jpg|jpeg|png|webp|gif)$/i);
      return underscore ? parseInt(underscore[1], 10) : 0;
    };
    const byNorm = new Map<string, string>();
    for (const url of raw) {
      const n = normalizeImageUrlForDedup(url);
      const existing = byNorm.get(n);
      if (!existing || sizeScore(url) > sizeScore(existing)) byNorm.set(n, url);
    }
    return Array.from(byNorm.values());
  };

  const extractImagesFromHtml = (html: string, baseUrlStr: string): string[] => {
    const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
    const srcsetRegex = /srcset=["']([^"']+)["']/gi;
    const bgImageRegex = /background-image:\s*url\(["']?([^"')]+)["']?\)/gi;
    const dataOriginalRegex = /data-src=["']([^"']+)["']/gi;
    
    const urls = new Set<string>();
    
    let match;
    while ((match = imgRegex.exec(html)) !== null) {
      if (isValidImageUrl(match[1])) urls.add(match[1]);
    }
    while ((match = srcsetRegex.exec(html)) !== null) {
      const srcsetUrls = match[1].split(',').map(s => s.trim().split(' ')[0]);
      srcsetUrls.forEach(url => { if (isValidImageUrl(url)) urls.add(url); });
    }
    while ((match = bgImageRegex.exec(html)) !== null) {
      if (isValidImageUrl(match[1])) urls.add(match[1]);
    }
    while ((match = dataOriginalRegex.exec(html)) !== null) {
      if (isValidImageUrl(match[1])) urls.add(match[1]);
    }
    
    let baseUrl: URL;
    try {
      baseUrl = new URL(baseUrlStr);
    } catch {
      return [];
    }
    const resolved = Array.from(urls).map(url => {
      if (url.startsWith('//')) return `https:${url}`;
      if (url.startsWith('/')) return `${baseUrl.origin}${url}`;
      if (!url.startsWith('http')) return `${baseUrl.origin}/${url}`;
      return url;
    }).filter(url => {
      return !url.includes('avatar') && !url.includes('icon') && !url.includes('logo') && !url.includes('emoji');
    });
    // Dedupe using same normalization as merge (Tumblr _500, s1280, query params)
    const seen = new Set<string>();
    return resolved.filter(url => {
      const n = normalizeImageUrlForDedup(url);
      if (seen.has(n)) return false;
      seen.add(n);
      return true;
    });
  };

  const isValidImageUrl = (url: string): boolean => {
    if (!url) return false;
    const lower = url.toLowerCase();
    return lower.includes('.jpg') || lower.includes('.jpeg') || lower.includes('.png') || 
           lower.includes('.webp') || lower.includes('.gif') || lower.includes('image');
  };
  
  const addManualGalleryImage = (url: string) => {
    if (url && isValidImageUrl(url) && !galleryImages.includes(url)) {
      setGalleryImages(prev => [...prev, url]);
      setGallerySelectedImages(prev => new Set([...prev, url]));
    }
  };
  
  const removeGalleryImage = (url: string) => {
    setGalleryImages(prev => prev.filter(u => u !== url));
    setGallerySelectedImages(prev => {
      const next = new Set(prev);
      next.delete(url);
      return next;
    });
  };
  
  const toggleGalleryImageSelection = (url: string) => {
    setGallerySelectedImages(prev => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };
  
  const selectAllGalleryImages = () => {
    setGallerySelectedImages(new Set(galleryImages));
  };
  
  const deselectAllGalleryImages = () => {
    setGallerySelectedImages(new Set());
  };
  
  const emptyGalleryImages = () => {
    setGalleryImages([]);
    setGallerySelectedImages(new Set());
  };
  
  const analyzeGalleryStyle = async () => {
    const imagesToUse = gallerySelectedImages.size > 0
      ? galleryImages.filter(u => gallerySelectedImages.has(u))
      : galleryImages;
    if (imagesToUse.length === 0 || !apiKey) return;
    
    // Get selected aspects to copy
    const selectedAspects: string[] = [];
    if (galleryCheckboxes.lighting) selectedAspects.push('lighting style and techniques');
    if (galleryCheckboxes.poses) selectedAspects.push('poses and body positioning');
    if (galleryCheckboxes.bodyTypes) selectedAspects.push('body types and physiques');
    if (galleryCheckboxes.colorGrading) selectedAspects.push('color grading and color palette');
    if (galleryCheckboxes.environment) selectedAspects.push('environments and backgrounds');
    if (galleryCheckboxes.cameraAngles) selectedAspects.push('camera angles and perspectives');
    if (galleryCheckboxes.composition) selectedAspects.push('composition and framing');
    if (galleryCheckboxes.mood) selectedAspects.push('mood and atmosphere');
    if (galleryCheckboxes.skinTexture) selectedAspects.push('skin texture and appearance');
    if (galleryCheckboxes.clothing) selectedAspects.push('clothing and accessories style');
    
    // Add custom aspects
    if (galleryCustomCopy.trim()) {
      galleryCustomCopy.split(',').forEach(item => {
        if (item.trim()) selectedAspects.push(item.trim());
      });
    }
    
    if (selectedAspects.length === 0) {
      setError('Please select at least one aspect to copy from the gallery');
      return;
    }
    
    setAiQMLoading(true);
    
    try {
      // Use all selected images (no limit)
      const imagesToAnalyze = imagesToUse;
      
      // Pre-fetch any images not yet in cache (for display + API)
      if (window.electronAPI?.fetchImage) {
        await Promise.all(imagesToAnalyze
          .filter(url => !url.startsWith('data:') && !galleryImageProxyCache[url])
          .map(async url => {
            const dataUrl = await window.electronAPI!.fetchImage!(url);
            if (dataUrl) galleryImageProxyCache[url] = dataUrl;
          })
        );
      }
      
      // Build message - use cached data URL when available (more reliable than external URLs)
      const imageContents = imagesToAnalyze.map(url => ({
        type: 'image_url' as const,
        image_url: { url: galleryImageProxyCache[url] || url, detail: 'high' as const },
      }));
      
      const messages = [
        {
          role: 'user',
          content: [
            ...imageContents,
            {
              type: 'text',
              text: `You are analyzing these ${imagesToAnalyze.length} images from a gallery. Extract a LIBRARY of variations so each application can randomize.

ASPECTS TO EXTRACT (describe each image's specific version):
${selectedAspects.map(a => `- ${a}`).join('\n')}

CRITICAL: Each instruction must FAITHFULLY describe what you see in THAT specific image. Do not generalize.

Your task:
1. For EACH image, write a detailed modifier instruction describing ONLY what you observe in THAT image for the selected aspects
2. Each instruction must be specific to that image — poses, lighting, composition, etc. as they actually appear
3. The variations should feel like they came from the same gallery (same style/focus) but be DISTINCT — different poses, angles, setups

Output a JSON array of strings. One instruction per image. Example:
["Detailed instruction for image 1's pose/lighting/etc...", "Detailed instruction for image 2's pose/lighting/etc...", ...]

Be extremely detailed. Use professional terminology. Each instruction should be 50-200 words.
Output ONLY the JSON array. No explanations or preamble.`
            },
          ],
        },
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const content = response.choices?.[0]?.message?.content || '';
      
      // Parse JSON array of variations
      let library: string[] = [];
      let fallbackInstruction = '';
      try {
        const parsed = JSON.parse(content.replace(/```json\n?|\n?```/g, '').trim());
        library = Array.isArray(parsed) ? parsed.filter((s: unknown) => typeof s === 'string' && s.trim().length > 20).map((s: string) => s.trim()) : [];
      } catch {
        // Fallback: treat as single instruction
        fallbackInstruction = content.trim();
      }
      
      // Use first as main instruction; library enables randomization when applying
      const instruction = library.length > 0 ? library[0] : fallbackInstruction;
      setNewQMInstruction(instruction);
      setNewQMLibrary(library.length > 1 ? library : []);
      setNewQMLabel(newQMLabel || 'Gallery Style');
      setUseAIForQM(false);
      setAiQMMode('image');
    } catch (err: any) {
      setError(err.message || 'Failed to analyze gallery style');
    } finally {
      setAiQMLoading(false);
    }
  };

  // AI Questions Mode Functions - now supports reference image
  const generateAIQuestions = async () => {
    if (!apiKey) return;
    setAiQMLoading(true);
    try {
      let messages: any[];
      
      // If we have a reference image, analyze it to generate questions
      if (qmReferenceImage) {
        const base64Data = qmReferenceImage.split(',')[1];
        const mimeType = qmReferenceImage.split(';')[0].split(':')[1] || 'image/jpeg';
        const whatToCopy = qmCopyWhat || newQMLabel || 'the main visual elements';
        
        messages = [
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${base64Data}`,
                  detail: 'high',
                },
              },
              {
                type: 'text',
                text: `You are analyzing this reference image to help create a modifier instruction.

THE USER WANTS TO COPY: "${whatToCopy}"

First, analyze what you see in the image for this specific element. Then generate 4-6 SPECIFIC questions that reference what you actually see.

For example, if copying a butt and you see it's athletic and heart-shaped, ask:
- "I see the butt is athletic and heart-shaped with high placement. Do you want exactly this, or adjust the shape?"
- "The glutes show defined striations - should I include this muscle definition or make it softer?"
- "It projects outward significantly - keep this projection or modify it?"

Your questions should:
- Reference SPECIFIC details you observe in the image
- Offer the user choices to keep as-is or modify
- Cover size, shape, texture, definition, placement as relevant

Output ONLY a JSON array of question strings. Example:
["I see X in the image - do you want to keep this or change it to Y?", "The image shows Z - should this be more/less pronounced?"]`
              },
            ],
          },
        ];
      } else {
        // No reference image - just ask generic questions based on label
        messages = [
          {
            role: 'user',
            content: `You are helping create a modifier instruction for an AI image generator prompt editor. The user wants to create a modifier called "${newQMLabel}".

Generate 4-6 specific questions to ask the user so you can create the most detailed and realistic instruction possible.

Questions should help determine:
- Exact specifications (size, shape, degree of change, measurements if applicable)
- Style preferences (natural vs exaggerated, subtle vs dramatic, athletic vs soft)
- Technical details relevant to the modification (muscle definition, fat distribution, skin texture)
- Any constraints or things to preserve from the original

Output ONLY a JSON array of question strings, nothing else. Example:
["What specific size are you looking for (small/medium/large/very large)?", "Should the shape be round, heart-shaped, or athletic?", "How much muscle definition should be visible?"]`
          }
        ];
      }

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const content = response.choices?.[0]?.message?.content || '[]';
      
      // Parse the JSON array
      const questions = JSON.parse(content.replace(/```json\n?|\n?```/g, '').trim());
      setAiQMQuestions(questions);
      setAiQMAnswers(new Array(questions.length).fill(''));
      setAiQMStep('questions');
    } catch (err: any) {
      setError(err.message || 'Failed to generate questions');
    } finally {
      setAiQMLoading(false);
    }
  };

  const generateAIInstruction = async () => {
    if (!apiKey) return;
    setAiQMLoading(true);
    try {
      const qaPairs = aiQMQuestions.map((q, i) => `Q: ${q}\nA: ${aiQMAnswers[i] || 'Keep as shown in image'}`).join('\n\n');
      const whatToCopy = qmCopyWhat || newQMLabel || 'the visual elements';
      
      let messages: any[];
      
      // If we have a reference image, include it in the final generation
      if (qmReferenceImage) {
        const base64Data = qmReferenceImage.split(',')[1];
        const mimeType = qmReferenceImage.split(';')[0].split(':')[1] || 'image/jpeg';
        
        messages = [
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${base64Data}`,
                  detail: 'high',
                },
              },
              {
                type: 'text',
                text: `You are creating a modifier instruction based on this REFERENCE IMAGE.

WHAT TO COPY: "${whatToCopy}"
MODIFIER NAME: "${newQMLabel || whatToCopy}"

User's refinement answers:
${qaPairs}

ANALYZE THE IMAGE and write an EXTREMELY DETAILED instruction that would recreate what you see, adjusted by the user's answers.

Be explicit and anatomically precise. Describe:
- Exact size (use comparisons: "volleyball-sized", "cantaloupe-sized")
- Exact shape (round, teardrop, heart-shaped, etc.)
- Firmness/muscle definition you observe
- Proportions and placement
- Texture and skin appearance
- Any distinctive features visible

Output ONLY the instruction. No explanations. Be explicit.`
              },
            ],
          },
        ];
      } else {
        // No reference image
        messages = [
          {
            role: 'user',
            content: `You are creating a modifier instruction for an AI image generator.

Modifier Name: "${newQMLabel}"

User's answers:
${qaPairs}

Write an extremely detailed physical description instruction. Include:

FOR BODY PARTS (butt, breasts, etc.):
- Exact size description (use comparisons: "volleyball-sized", "melon-sized", "grapefruit-sized")
- Shape (round, teardrop, heart-shaped, pear-shaped, etc.)
- Firmness/softness (athletic and firm, soft and natural, etc.)
- Muscle definition visible
- How it relates to waist/hip ratio
- Projection (how far it extends)
- Placement (high, low, wide-set, etc.)
- Skin texture and any distinctive features

FOR LIGHTING:
- Direction and quality
- Shadow placement
- Highlight areas

FOR POSES:
- Body position details
- Weight distribution
- Muscle tension

Output ONLY the instruction. No explanations. Be explicit and anatomically precise.`
          }
        ];
      }

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const instruction = response.choices?.[0]?.message?.content || '';
      setNewQMInstruction(instruction.trim());
      setAiQMStep('label');
      setUseAIForQM(false);
      // Keep reference image cleared after generating
      setQmReferenceImage(null);
      setQmCopyWhat('');
    } catch (err: any) {
      setError(err.message || 'Failed to generate instruction');
    } finally {
      setAiQMLoading(false);
    }
  };


  const applyCameraAngle = async (angle: typeof CAMERA_ANGLES[0]) => {
    if (!result || !getCurrentApiKey()) {
      if (!getCurrentApiKey()) setShowApiKeyModal(true);
      return;
    }
    setApplyingCameraAngle(true);
    setError(null);
    try {
      // Pre-scan for angle-related phrases so we can tell the AI exactly what to replace
      const anglePatterns = [
        /\b(?:low|high|top[- ]?down|bird'?s?[- ]?eye|worm'?s?[- ]?eye|straight[- ]?on|eye[- ]?level|hero[- ]?view)\s+(?:shot|view|angle)?(?:\s+\d+°?\s*(?:from\s+)?(?:below|above))?/gi,
        /\b(?:shot|view|angle)\s+(?:from\s+)?(?:below|above)\s*(?:\d+°)?/gi,
        /\b\d+°\s*(?:from\s+)?(?:below|above)/gi,
        /\bcamera\s+(?:low|high|top[- ]?down|angle)[^;,.]*/gi,
        /\b(?:at|from)\s+[\d.]+\s*m\s+height/gi,
        /\bprofile\s+\d\/\d\s+view/gi,
      ];
      const found = new Set<string>();
      for (const re of anglePatterns) {
        const matches = result.match(re);
        if (matches) matches.forEach(m => found.add(m.trim()));
      }
      const foundList = found.size ? `\n\nPHRASES TO REPLACE (found in prompt — update every one):\n${[...found].map(f => `- "${f}"`).join('\n')}\n` : '';

      const messages = [
        {
          role: 'user',
          content: `You are an expert image prompt editor. Rewrite this prompt to use the NEW camera angle: "${angle.phrase}" (${angle.label}, ${angle.degrees}°).

CURRENT PROMPT:
"""
${result}
"""
${foundList}

CRITICAL: Replace EVERY angle reference. Search ALL sections (A), B), C), every paragraph, summaries. Update:
- Angle terms: low angle, high angle, top-down, bird's eye, worm's eye, straight on, eye-level
- Degree phrases: "45° from below", "from above", etc.
- Camera position: "camera low angle", "at 0.5m height", "eye level"
- View descriptions: "profile 3/4 view" (adjust for new angle)
- Summaries: any section that describes the shot must use the new angle

RULES:
1. NO old angle text may remain. Every occurrence must be updated.
2. Preserve structure (A), B), C)) and all non-angle content (subject, attire, lighting, negatives).
3. Update camera height/position if mentioned.
4. Adjust what's visible (e.g. top-down = overhead; worm's eye = from below).

Output ONLY the complete rewritten prompt. No explanations.`,
        },
      ];
      let content: string;
      if (aiProvider === 'grok') {
        const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
        content = response.choices?.[0]?.message?.content || '';
      } else {
        const response = await callClaudeAPI(claudeApiKey, messages);
        content = response.content?.[0]?.text || '';
      }
      // Extract prompt (handle markdown code blocks, quotes)
      let trimmed = content.trim();
      const mdMatch = trimmed.match(/```(?:\w+)?\s*([\s\S]*?)```/);
      if (mdMatch) trimmed = mdMatch[1].trim();
      trimmed = trimmed.replace(/^["']|["']$/g, '').trim();
      if (trimmed.length > 50) setResult(trimmed);
      else setError('Angle update failed — try again');
    } catch (err: any) {
      setError(err.message || 'Failed to apply camera angle');
    } finally {
      setApplyingCameraAngle(false);
    }
  };

  const likeCurrentPrompt = () => {
    if (!result) return;
    const entry: LikedPrompt = { prompt: result, thumbnail: image || undefined };
    const newLikes = [...likedPrompts, entry];
    setLikedPrompts(newLikes);
    localStorage.setItem('av_liked_prompts', JSON.stringify(newLikes));
  };

  const removeLike = (index: number) => {
    const newLikes = likedPrompts.filter((_, i) => i !== index);
    setLikedPrompts(newLikes);
    localStorage.setItem('av_liked_prompts', JSON.stringify(newLikes));
  };

  const clearAllLikes = () => {
    setLikedPrompts([]);
    localStorage.removeItem('av_liked_prompts');
  };

  // ============ PROMPT ELEMENT LIBRARY FUNCTIONS ============
  
  // Extract elements from a prompt using AI
  const extractElementsFromPrompt = async (promptText: string, thumbnailImage?: string) => {
    if (!apiKey) {
      setError('API key required for extraction');
      return;
    }
    
    setExtracting(true);
    setExtractedElements([]);
    
    try {
      const messages = [
        {
          role: 'user',
          content: `You are an expert at analyzing image generation prompts. Extract SPECIFIC, REUSABLE elements from this prompt.

PROMPT TO ANALYZE:
"${promptText}"

Extract elements for EACH of these categories (if present in the prompt):
1. CAMERA - lens type, aperture, film stock, camera model, angle
2. LIGHTING - light direction, quality, shadows, highlights, color temperature
3. POSE - body position, gesture, weight distribution, stance
4. BODY_TYPE - overall physique, build, proportions
5. BREAST_SIZE - size, shape, description if mentioned
6. BUTT_SIZE - shape, size if mentioned
7. SKIN - texture, tone, details, tan lines, wetness, oil
8. HAIR - color, style, length, texture
9. AESTHETIC - overall artistic style, mood, vibe
10. ENVIRONMENT - setting, background, location, props
11. CLOTHING - attire or state of dress/undress
12. COMPOSITION - framing, angle, focal point, rule of thirds
13. MOOD - emotional tone, atmosphere, expression
14. COLOR_GRADING - color palette, tones, contrast, film look

OUTPUT FORMAT (JSON array):
[
  {
    "category": "camera",
    "label": "Brief descriptive name",
    "value": "The exact text/description to reuse"
  },
  ...
]

RULES:
- Only include categories that have SPECIFIC, EXTRACTABLE content
- The "value" should be a self-contained, reusable snippet
- Make the "label" short but descriptive (e.g., "Soft Golden Hour" for lighting)
- Extract the ACTUAL text from the prompt, not generic descriptions
- Skip categories that aren't meaningfully described in the prompt

Output ONLY the JSON array, no other text.`
        }
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const content = response.choices?.[0]?.message?.content?.trim() || '';
      
      // Parse JSON response
      try {
        // Handle markdown code blocks if present
        let jsonStr = content;
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (jsonMatch) {
          jsonStr = jsonMatch[1].trim();
        }
        
        const parsed = JSON.parse(jsonStr);
        
        if (Array.isArray(parsed)) {
          const elements: Partial<PromptElement>[] = parsed.map((item: any) => ({
            category: item.category?.toLowerCase().replace('_', '-') as PromptElementCategory,
            label: item.label || 'Untitled',
            value: item.value || '',
            thumbnail: thumbnailImage,
            sourcePrompt: promptText,
          }));
          setExtractedElements(elements.filter(e => e.value && e.category));
        }
      } catch (parseErr) {
        console.error('Failed to parse extraction response:', parseErr);
        setError('Failed to parse extracted elements. Try again.');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to extract elements');
    } finally {
      setExtracting(false);
    }
  };

  // Save an extracted element to the library
  const saveElementToLibrary = (element: Partial<PromptElement>) => {
    if (!element.value || !element.category) return;
    
    const newElement: PromptElement = {
      id: `elem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      category: element.category,
      label: element.label || 'Untitled',
      value: element.value,
      thumbnail: element.thumbnail,
      sourcePrompt: element.sourcePrompt,
      timestamp: Date.now(),
      tags: [],
    };
    
    setPromptElements(prev => [...prev, newElement]);
  };

  // Save all extracted elements at once
  const saveAllExtractedElements = () => {
    extractedElements.forEach(elem => saveElementToLibrary(elem));
    setExtractedElements([]);
    setShowExtractModal(false);
  };

  // Delete an element from the library
  const deleteElementFromLibrary = (id: string) => {
    setPromptElements(prev => prev.filter(e => e.id !== id));
    setSelectedElementsToInject(prev => prev.filter(i => i !== id));
  };

  // Add a manual element to the library
  const addManualElement = () => {
    if (!manualElementValue.trim()) return;
    
    const newElement: PromptElement = {
      id: `elem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      category: manualElementCategory,
      label: manualElementLabel.trim() || 'Custom Element',
      value: manualElementValue.trim(),
      thumbnail: image || undefined,
      timestamp: Date.now(),
      tags: [],
    };
    
    setPromptElements(prev => [...prev, newElement]);
    setManualElementLabel('');
    setManualElementValue('');
  };

  // Inject selected elements into the current prompt
  const injectElementsIntoPrompt = async () => {
    if (selectedElementsToInject.length === 0) return;
    if (!apiKey) {
      setError('API key required');
      return;
    }
    
    const elementsToInject = promptElements.filter(e => selectedElementsToInject.includes(e.id));
    
    if (!result) {
      // If no existing prompt, just combine the elements
      const combined = elementsToInject.map(e => `[${e.label}]: ${e.value}`).join('\n\n');
      setResult(combined);
      setSelectedElementsToInject([]);
      setShowInjectPanel(false);
      return;
    }
    
    // Use AI to intelligently inject elements into existing prompt
    setApplyingSpecial(true);
    
    try {
      const elementDescriptions = elementsToInject.map(e => 
        `${e.category.toUpperCase()}: "${e.value}"`
      ).join('\n');
      
      const messages = [
        {
          role: 'user',
          content: `You are an expert prompt editor. Intelligently integrate these saved elements into an existing prompt.

EXISTING PROMPT:
"${result}"

ELEMENTS TO INTEGRATE:
${elementDescriptions}

YOUR TASK:
1. Identify where each element category belongs in the prompt structure
2. Replace or enhance the relevant sections with the new elements
3. Maintain the overall flow and coherence of the prompt
4. If the element category doesn't exist in the original, add it appropriately
5. Keep the same format and structure

Stay under ${budget} characters.
Output ONLY the modified prompt, nothing else.`
        }
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      let content = response.choices?.[0]?.message?.content?.trim() || '';
      
      if (isOverBudget(content, budget)) {
        content = await condenseToBudget(content, budget);
      }
      
      setResult(content);
      setSelectedElementsToInject([]);
      setShowInjectPanel(false);
    } catch (err: any) {
      setError(err.message || 'Failed to inject elements');
    } finally {
      setApplyingSpecial(false);
    }
  };

  // Filter and search the element library
  const getFilteredElements = () => {
    return promptElements.filter(elem => {
      const matchesCategory = elementLibraryFilter === 'all' || elem.category === elementLibraryFilter;
      const matchesSearch = !elementLibrarySearch || 
        elem.label.toLowerCase().includes(elementLibrarySearch.toLowerCase()) ||
        elem.value.toLowerCase().includes(elementLibrarySearch.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  };

  // ============ END PROMPT ELEMENT LIBRARY FUNCTIONS ============

  const generateSurprise = async () => {
    if (!apiKey || likedPrompts.length === 0) {
      if (likedPrompts.length === 0) {
        setError('Like some prompts first so I can learn your preferences!');
      }
      return;
    }
    setSurpriseLoading(true);
    setError(null);
    try {
      // Take the last 10 liked prompts (most recent preferences)
      const recentLikes = likedPrompts.slice(-10).map(x => x.prompt);
      
      const messages = [
        {
          role: 'user',
          content: `You are an AI that has learned a user's visual preferences from prompts they've liked. Analyze these liked prompts and generate a NEW, ORIGINAL prompt that matches their taste.

LIKED PROMPTS (what the user enjoys):
${recentLikes.map((p, i) => `--- Liked #${i + 1} ---\n${p}`).join('\n\n')}

YOUR TASK:
1. Analyze patterns in what the user likes:
   - Body types they prefer
   - Poses they enjoy
   - Lighting styles
   - Settings/environments
   - Artistic styles
   - Any recurring themes

2. Generate a COMPLETELY NEW prompt that:
   - Combines elements they've shown preference for
   - Creates something fresh they haven't seen
   - Maintains the same detailed format
   - Is explicit and anatomically detailed
   - Would likely appeal to their taste

Output ONLY the new prompt. No explanations, no analysis, just the prompt itself.`
        }
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      const content = response.choices?.[0]?.message?.content || '';
      setResult(content.trim());
    } catch (err: any) {
      setError(err.message || 'Failed to generate surprise');
    } finally {
      setSurpriseLoading(false);
    }
  };

  const applySpecialInstructions = async (instructionText?: string, currentPrompt?: string, skipLoadingState?: boolean): Promise<string | null> => {
    const text = instructionText ?? specialInstructions;
    const basePrompt = currentPrompt ?? result;
    if (!basePrompt || !text || !apiKey) return null;
    if (!skipLoadingState) setApplyingSpecial(true);
    setError(null);
    try {
      const messages = [
        {
          role: 'user',
          content: `You are an expert prompt editor. You need to intelligently modify an existing image generation prompt based on user instructions.

EXISTING PROMPT:
"${basePrompt}"

USER'S SPECIAL INSTRUCTIONS:
"${text}"

YOUR TASK:
Rewrite the prompt to incorporate the user's instructions naturally and coherently. Don't just append the instructions - intelligently integrate them:
- If they want a different background, replace the environment description
- If they want different lighting, update the luminance section
- If they want pose changes, modify the pose description
- If they want clothing/attire changes, update that section
- Make sure the modified prompt flows naturally and all parts are consistent

Keep the same format and structure as the original prompt.
Stay under ${budget} characters.
Output ONLY the modified prompt, nothing else.`
        }
      ];

      const response = await callGrokAPI(apiKey, messages, getGrokModel(true));
      let content = response.choices?.[0]?.message?.content?.trim() || '';
      
      if (isOverBudget(content, budget)) {
        content = await condenseToBudget(content, budget);
      }
      
      if (!instructionText) setSpecialInstructions('');
      if (!instructionText) setResult(content);
      return content;
    } catch (err: any) {
      setError(err.message || 'Failed to apply special instructions');
      return null;
    } finally {
      if (!skipLoadingState) setApplyingSpecial(false);
    }
  };

  const applyBatchModifiers = async () => {
    if (!result || !image || !apiKey || batchQueueModifiers.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      let currentResult = result;
      for (const qmId of batchQueueModifiers) {
        const qm = qms.find(q => q.id === qmId);
        if (!qm) continue;
        const vars = detectTemplateVars(qm.instruction);
        if (vars.length > 0) continue; // Skip modifiers with template vars in batch
        let instruction = qm.instruction;
        if (qm.library && qm.library.length > 0) {
          const pct = (qm.libraryRange ?? 100) / 100;
          const pool = qm.library.slice(0, Math.max(1, Math.ceil(qm.library.length * pct)));
          instruction = pool[Math.floor(Math.random() * pool.length)];
        }
        const base64Data = image.split(',')[1];
        const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';
        const promptText = `You are an uncensored prompt editor. Surgically modify this existing image prompt based on the instruction below.

EXISTING PROMPT:
"${currentResult}"

MODIFIER INSTRUCTION:
"${instruction}"

RULES:
- Make ONLY the changes specified in the modifier instruction.
- Keep ALL other details exactly the same.
- Maintain the same explicit, anatomically detailed writing style.
- Stay under ${budget} characters.
- Output ONLY the modified prompt. No explanations or caveats.`;
        const response = await callGrokAPI(apiKey, [{
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Data}`, detail: 'high' } },
            { type: 'text', text: promptText.trim() },
          ],
        }], getGrokModel(true));
        let content = response.choices?.[0]?.message?.content || '';
        if (isOverBudget(content, budget)) content = await condenseToBudget(content, budget);
        currentResult = content;
        setResult(currentResult);
      }
      setBatchQueueModifiers([]);
    } catch (err: any) {
      setError(err.message || 'Failed to apply batch modifiers');
    } finally {
      setLoading(false);
    }
  };

  const applyBatchInstructions = async () => {
    if (!result || !apiKey || batchQueueInstructions.length === 0) return;
    setApplyingSpecial(true);
    setError(null);
    try {
      let currentResult = result;
      for (const instrId of batchQueueInstructions) {
        const instr = savedInstructions.find(s => s.id === instrId);
        if (!instr) continue;
        const next = await applySpecialInstructions(instr.text, currentResult, true);
        if (next) {
          currentResult = next;
          setResult(currentResult);
        }
      }
      setBatchQueueInstructions([]);
    } catch (err: any) {
      setError(err.message || 'Failed to apply batch instructions');
    } finally {
      setApplyingSpecial(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white font-sans selection:bg-purple-500/30" onPaste={handlePaste}>
      <Header />
      
      {/* Sticky Toolbar - Always visible */}
      <div 
        className="sticky top-0 z-40 bg-black/90 backdrop-blur-md border-b border-white/5 px-4 py-2"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div 
          className="max-w-6xl mx-auto flex items-center justify-between gap-4"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          {/* Left side: System Prompt Settings */}
          <div className="flex items-center gap-2">
            <span className="text-[9px] text-zinc-600 uppercase tracking-wider mr-1">System Prompts:</span>
            <button 
              onClick={() => {
                setTempSystemPrompt(systemPrompt);
                setShowSystemPromptModal(true);
              }}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] transition-all bg-zinc-800/80 border border-white/10 text-zinc-400 hover:text-white hover:border-purple-500/50"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
              </svg>
              Edit Image AI
            </button>
            <button 
              onClick={() => {
                setTempRoleplayPrompt(roleplayPrompt);
                setShowRoleplayPromptModal(true);
              }}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] transition-all bg-zinc-800/80 border border-white/10 text-pink-400 hover:text-pink-300 hover:border-pink-500/50"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
              </svg>
              Edit Roleplay AI
            </button>
          </div>
          
          {/* Right side: Layout, AI Provider & API */}
          <div className="flex items-center gap-2">
            {/* Layout Customization */}
            <button
              onClick={() => setShowLayoutModal(true)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] transition-all bg-zinc-800/80 border border-white/10 text-cyan-400 hover:text-cyan-300 hover:border-cyan-500/50"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z"/>
              </svg>
              Layout
            </button>
            
            {/* AI Provider Toggle */}
            <div className="flex items-center gap-1 bg-zinc-800/80 border border-white/10 rounded-lg p-1">
              <button
                onClick={() => switchProvider('grok')}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
                  aiProvider === 'grok' 
                    ? 'bg-orange-600 text-white' 
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Grok
              </button>
              <button
                onClick={() => switchProvider('claude')}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
                  aiProvider === 'claude' 
                    ? 'bg-amber-600 text-white' 
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Claude
              </button>
            </div>
            <button 
              onClick={() => setShowApiKeyModal(true)}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] transition-all ${
                getCurrentApiKey() ? 'bg-green-900/30 border border-green-500/30 text-green-400' : 'bg-red-900/30 border border-red-500/30 text-red-400'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${getCurrentApiKey() ? 'bg-green-500' : 'bg-red-500'}`} />
              {getCurrentApiKey() ? 'API ✓' : 'API Key'}
            </button>
          </div>
        </div>
      </div>
      
      <main className="max-w-6xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Input Column - order respects widgetOrder */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Source Image Widget */}
          {getColumnWidgets('left').some(w => w.id === 'source-image') && (
          <div style={{ order: getColumnWidgets('left').findIndex(w => w.id === 'source-image') }}>
          <section className={`space-y-4 bg-zinc-900/30 border border-white/5 rounded-xl p-4 transition-all ${!isWidgetVisible('source-image') ? 'hidden' : ''}`}>
            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest border-l-2 border-purple-600 pl-3 flex items-center gap-2">
              📷 Source Optical Data
            </h2>
            <div 
              ref={imageContainerRef}
              className={`relative border-2 border-dashed rounded-xl transition-all duration-300 flex flex-col items-center justify-center p-8 text-center h-64 select-none
                ${image ? 'border-purple-600/50 bg-purple-900/10' : 'border-white/10'}
                ${regionModeEnabled && image ? 'cursor-crosshair' : ''}`}
              onMouseDown={image && regionModeEnabled ? handleRegionMouseDown : undefined}
              onMouseMove={image && regionModeEnabled ? handleRegionMouseMove : undefined}
              onMouseUp={image && regionModeEnabled ? handleRegionMouseUp : undefined}
              onMouseLeave={image && regionModeEnabled ? handleRegionMouseUp : undefined}
            >
              {image ? (
                <>
                  <img src={image} alt="Preview" className="absolute inset-0 w-full h-full object-cover rounded-lg opacity-40 blur-sm" />
                  <img src={image} alt="Preview" className="relative h-full object-contain z-10 rounded shadow-2xl pointer-events-none" />
                  
                  {/* Region Selection Overlay */}
                  {regionSelection && regionSelection.width > 2 && regionSelection.height > 2 && (
                    <div 
                      className="absolute border-2 border-cyan-400 bg-cyan-400/20 z-30 pointer-events-none"
                      style={{
                        left: `${regionSelection.x}%`,
                        top: `${regionSelection.y}%`,
                        width: `${regionSelection.width}%`,
                        height: `${regionSelection.height}%`,
                      }}
                    >
                      <span className="absolute -top-5 left-0 text-[9px] text-cyan-400 bg-black/80 px-1 rounded">
                        Focus Region
                      </span>
                    </div>
                  )}
                  
                  <button onClick={() => { setImage(null); setRegionSelection(null); setExifData(null); }} className="absolute top-4 right-4 z-20 bg-black/80 hover:bg-red-900 p-2 rounded-full transition-colors">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
                  </button>
                  
                  {/* Region selection controls */}
                  <div className="absolute top-4 left-4 z-20 flex gap-1">
                    <button 
                      onClick={(e) => { e.stopPropagation(); setRegionModeEnabled(!regionModeEnabled); }} 
                      className={`px-2 py-1 rounded text-[10px] transition-colors ${
                        regionModeEnabled 
                          ? 'bg-cyan-600 text-white' 
                          : 'bg-black/80 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {regionModeEnabled ? '✓ Region Mode' : '⬚ Region Mode'}
                    </button>
                    {regionSelection && (
                      <button 
                        onClick={(e) => { e.stopPropagation(); setRegionSelection(null); setFocusField(''); }} 
                        className="bg-red-600/80 hover:bg-red-500 px-2 py-1 rounded text-[10px] transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  
                  {regionModeEnabled && (
                    <p className="absolute bottom-2 left-2 z-20 text-[9px] text-cyan-400 bg-black/80 px-2 py-1 rounded">
                      Click and drag to select focus region
                    </p>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto">
                    <svg className="w-8 h-8 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                    </svg>
                  </div>
                  <p className="text-zinc-500 text-sm">Paste image (Cmd+V)</p>
                </div>
              )}
            </div>
            
            {/* EXIF Data Display */}
            {exifData && Object.keys(exifData).length > 0 && (
              <div className="p-2 bg-zinc-900/50 border border-white/5 rounded-lg">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9px] text-zinc-500 uppercase">Camera Info</span>
                  <label className="flex items-center gap-1 text-[9px] text-zinc-400">
                    <input 
                      type="checkbox" 
                      checked={showExifInPrompt} 
                      onChange={(e) => setShowExifInPrompt(e.target.checked)}
                      className="w-3 h-3"
                    />
                    Include in prompt
                  </label>
                </div>
                <div className="text-[10px] text-zinc-400">
                  {Object.entries(exifData).map(([k, v]) => (
                    <span key={k} className="mr-3">{k}: {v}</span>
                  ))}
                </div>
              </div>
            )}
            {/* Hidden file input */}
            <input 
              ref={fileInputRef}
              type="file" 
              onChange={handleFileUpload} 
              className="hidden" 
              accept="image/*" 
            />
            {/* Upload button */}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 rounded-lg text-xs font-semibold bg-zinc-800 border border-white/10 hover:border-purple-500/50 hover:bg-zinc-700 transition-all flex items-center justify-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
              </svg>
              UPLOAD IMAGE
            </button>
            
            {/* Focus Field */}
            <div className={`p-3 bg-gradient-to-r from-amber-950/30 to-orange-950/20 border border-amber-500/20 rounded-xl space-y-2 transition-all ${!isWidgetVisible('focus-settings') ? 'hidden' : ''}`}>
              <label className="text-[10px] text-amber-400 uppercase tracking-wider font-semibold flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7"/>
                </svg>
                🎯 Focus On (Optional)
              </label>
              <input 
                type="text"
                value={focusField}
                onChange={(e) => setFocusField(e.target.value)}
                placeholder="e.g., the butt, the lighting, her face, the pose..."
                className="w-full bg-black/40 border border-amber-500/20 rounded-lg p-2.5 text-sm focus:ring-1 focus:ring-amber-500 outline-none transition-all placeholder:text-zinc-600"
              />
              
              {/* Exclusive Focus Checkbox */}
              {focusField.trim() && (
                <label className="flex items-center gap-2 cursor-pointer group">
                  <div 
                    onClick={() => setFocusExclusive(!focusExclusive)}
                    className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                      focusExclusive 
                        ? 'bg-amber-500 border-amber-500' 
                        : 'bg-transparent border-zinc-600 group-hover:border-amber-500/50'
                    }`}
                  >
                    {focusExclusive && (
                      <svg className="w-3 h-3 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/>
                      </svg>
                    )}
                  </div>
                  <span className="text-xs text-zinc-400 group-hover:text-zinc-300 transition-colors">
                    Exclusive focus (ignore rest of image)
                  </span>
                </label>
              )}
              
              <p className="text-[10px] text-zinc-500">
                {focusField.trim() ? (
                  focusExclusive ? 
                    <span className="text-amber-400">⚡ AI will ONLY describe "{focusField.trim()}" - nothing else</span> : 
                    <span className="text-amber-300">🎯 AI will emphasize "{focusField.trim()}" but include full context</span>
                ) : 
                  'Leave empty for full image analysis'
                }
              </p>
            </div>
            
            {/* Feature 24: Style Reference Image */}
            <div className={`p-3 bg-gradient-to-r from-pink-950/30 to-purple-950/20 border border-pink-500/20 rounded-xl space-y-2 transition-all ${!isWidgetVisible('style-reference') ? 'hidden' : ''}`}>
              <label className="text-[10px] text-pink-400 uppercase tracking-wider font-semibold flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"/>
                </svg>
                🎨 Style Reference (Optional)
              </label>
              
              {styleReferenceImage ? (
                <div className="relative">
                  <div className="w-full max-h-48 flex items-center justify-center bg-zinc-900/50 rounded-lg overflow-hidden">
                    <img src={styleReferenceImage} alt="Style reference" className="max-w-full max-h-48 w-auto h-auto object-contain rounded-lg" />
                  </div>
                  <button 
                    onClick={() => setStyleReferenceImage(null)}
                    className="absolute top-1 right-1 bg-black/80 hover:bg-red-900 p-1 rounded-full"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <div 
                    ref={styleRefPasteAreaRef}
                    className="flex-1 py-3 border border-dashed border-pink-500/30 rounded-lg text-xs text-pink-400 hover:border-pink-500/50 hover:bg-pink-900/10 transition-all cursor-pointer flex flex-col items-center justify-center gap-1 min-h-[72px]"
                    data-accepts-image-paste="true"
                    onClick={() => styleRefPasteAreaRef.current?.focus()}
                    onPaste={(e) => {
                      e.stopPropagation(); // Prevent global handler from intercepting
                      const items = e.clipboardData?.items;
                      if (items) {
                        for (let i = 0; i < items.length; i++) {
                          if (items[i].type.startsWith('image/')) {
                            const file = items[i].getAsFile();
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = (event) => {
                                if (event.target?.result) {
                                  setStyleReferenceImage(event.target.result as string);
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                            break;
                          }
                        }
                      }
                    }}
                    tabIndex={0}
                  >
                    <span>Click to focus, then ⌘V to paste</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => styleImageInputRef.current?.click()}
                    className="px-4 py-3 rounded-lg text-xs font-semibold bg-zinc-800 border border-white/10 hover:border-pink-500/50 hover:bg-pink-900/10 transition-all flex items-center gap-2 flex-shrink-0"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
                    </svg>
                    UPLOAD
                  </button>
                </div>
              )}
              <input 
                ref={styleImageInputRef}
                type="file" 
                onChange={handleStyleImageUpload} 
                className="hidden" 
                accept="image/*" 
              />
              
              {styleReferenceImage && (
                <>
                  <div className="flex gap-1">
                    {(['subject', 'style', 'both'] as const).map(mode => (
                      <button
                        key={mode}
                        onClick={() => setBlendMode(mode)}
                        className={`flex-1 py-1 rounded text-[10px] transition-all ${
                          blendMode === mode 
                            ? 'bg-pink-600 text-white' 
                            : 'bg-zinc-800 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {mode === 'subject' ? 'Subject from main' : mode === 'style' ? 'Style from ref' : 'Blend both'}
                      </button>
                    ))}
                  </div>
                  
                  <div className="space-y-1.5 pt-2 border-t border-pink-500/10">
                    <span className="text-[9px] text-pink-400/90 uppercase tracking-wider font-semibold block">Copy from reference:</span>
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                      {[...STYLE_REF_COPY_OPTIONS, ...styleRefCustomOptions.filter(x => !STYLE_REF_COPY_OPTIONS.includes(x)), ...styleRefSessionCustoms.filter(x => !STYLE_REF_COPY_OPTIONS.includes(x) && !styleRefCustomOptions.includes(x))].map(opt => (
                        <label key={opt} className="flex items-center gap-1 cursor-pointer group">
                          <input
                            type="checkbox"
                            checked={styleRefCopyOptions.has(opt)}
                            onChange={(e) => {
                              setStyleRefCopyOptions(prev => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(opt);
                                else next.delete(opt);
                                return next;
                              });
                            }}
                            className="w-3.5 h-3.5 rounded border-pink-500/30 bg-zinc-800 text-pink-500 focus:ring-pink-500"
                          />
                          <span className="text-[9px] text-zinc-400 group-hover:text-zinc-300">{opt}</span>
                        </label>
                      ))}
                    </div>
                    <div className="flex gap-1 pt-1">
                      <input
                        type="text"
                        value={styleRefCustomInput}
                        onChange={(e) => setStyleRefCustomInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && styleRefCustomInput.trim()) {
                            const val = styleRefCustomInput.trim().toLowerCase();
                            if (!STYLE_REF_COPY_OPTIONS.includes(val) && !styleRefCustomOptions.includes(val) && !styleRefSessionCustoms.includes(val)) {
                              setStyleRefCopyOptions(prev => new Set([...prev, val]));
                              setStyleRefSessionCustoms(prev => [...prev, val]);
                            } else if (STYLE_REF_COPY_OPTIONS.includes(val) || styleRefCustomOptions.includes(val) || styleRefSessionCustoms.includes(val)) {
                              setStyleRefCopyOptions(prev => new Set([...prev, val]));
                            }
                            setStyleRefCustomInput('');
                          }
                        }}
                        placeholder="Custom (type & Enter for this session)"
                        className="flex-1 px-2 py-1 bg-zinc-800 border border-pink-500/20 rounded text-[9px] placeholder:text-zinc-600 focus:ring-1 focus:ring-pink-500 outline-none"
                      />
                      <button
                        onClick={() => {
                          const val = styleRefCustomInput.trim().toLowerCase();
                          if (!val) return;
                          const inList = STYLE_REF_COPY_OPTIONS.includes(val) || styleRefCustomOptions.includes(val) || styleRefSessionCustoms.includes(val);
                          setStyleRefCopyOptions(prev => new Set([...prev, val]));
                          if (!inList) {
                            setStyleRefCustomOptions(prev => {
                              const next = [...prev.filter(x => x !== val), val];
                              localStorage.setItem('av_style_ref_custom_options', JSON.stringify(next));
                              return next;
                            });
                            setStyleRefSessionCustoms(prev => prev.filter(x => x !== val));
                          }
                          setStyleRefCustomInput('');
                        }}
                        className="px-2 py-1 rounded text-[9px] bg-pink-600/30 border border-pink-500/30 text-pink-400 hover:bg-pink-600/50 transition-colors"
                        title="Add to list for next time"
                      >
                        + Save
                      </button>
                    </div>
                  </div>
                </>
              )}
              
              <p className="text-[10px] text-zinc-500">
                {styleReferenceImage 
                  ? `Will extract ${blendMode === 'subject' ? 'subject from main image, style from reference' : blendMode === 'style' ? 'style elements from reference image' : 'elements from both images'}${styleRefCopyOptions.size > 0 ? ` (${[...styleRefCopyOptions].join(', ')})` : ''}`
                  : 'Click the box above and paste (⌘V) or upload an image'
                }
              </p>
            </div>
          </section>
          </div>
          )}

          {getColumnWidgets('left').some(w => w.id === 'photographer-style') && (
          <section className={`grid grid-cols-2 gap-4 bg-zinc-900/30 border border-white/5 rounded-xl p-4 transition-all ${!isWidgetVisible('photographer-style') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('left').findIndex(w => w.id === 'photographer-style') }}>
            <div className="col-span-2 mb-2">
              <h3 className="text-[10px] text-zinc-400 uppercase tracking-wider font-semibold">📸 Photographer & Style</h3>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Photographer Influence</label>
              <select 
                value={photographer} 
                onChange={(e) => setPhotographer(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none transition-all"
              >
                {PHOTOGRAPHERS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Artistic Style</label>
              <select 
                value={style} 
                onChange={(e) => setStyle(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none transition-all"
              >
                {STYLES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
          </section>
          )}

          {/* Camera/Film Simulation Section (left column rendering) */}
          {cameraInLeftColumn && (
            <section className={`bg-gradient-to-r from-cyan-950/30 to-blue-950/30 border border-cyan-500/20 rounded-xl p-4 space-y-4 transition-all ${!isWidgetVisible('camera-simulation') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('left').findIndex(w => w.id === 'camera-simulation') }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm">🎞️</span>
                  <h3 className="text-[10px] text-cyan-400 uppercase tracking-wider font-semibold">Camera / Film Simulation</h3>
                </div>
                <div className="flex items-center gap-2">
                  {/* View mode toggle */}
                  <div className="flex bg-zinc-800 rounded-lg p-0.5">
                    <button
                      onClick={() => setCameraViewMode('dropdown')}
                      className={`px-2 py-1 rounded text-[9px] transition-all ${
                        cameraViewMode === 'dropdown' 
                          ? 'bg-cyan-600 text-white' 
                          : 'text-zinc-400 hover:text-white'
                      }`}
                      title="Dropdown view"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"/>
                      </svg>
                    </button>
                    <button
                      onClick={() => setCameraViewMode('gallery')}
                      className={`px-2 py-1 rounded text-[9px] transition-all ${
                        cameraViewMode === 'gallery' 
                          ? 'bg-cyan-600 text-white' 
                          : 'text-zinc-400 hover:text-white'
                      }`}
                      title="Gallery view"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"/>
                      </svg>
                    </button>
                  </div>
                  <button
                    onClick={() => setShowCameraThumbnailManager(true)}
                    className="text-[9px] text-cyan-400/70 hover:text-cyan-300 bg-cyan-900/30 hover:bg-cyan-900/50 px-2 py-0.5 rounded-full transition-all flex items-center gap-1"
                    title="Manage thumbnails for camera presets"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                    </svg>
                  </button>
                  {camera !== 'none' && (
                    <span className="text-[9px] text-cyan-400/70 bg-cyan-900/30 px-2 py-0.5 rounded-full">
                      {cameraIntensity <= 25 ? 'Subtle' : cameraIntensity <= 50 ? 'Moderate' : cameraIntensity <= 75 ? 'Strong' : 'Dominant'}
                    </span>
                  )}
                </div>
              </div>
              
              {/* GALLERY VIEW */}
              {cameraViewMode === 'gallery' && (
                <div className="space-y-3">
                  {/* Gallery grid */}
                  <div className="grid grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
                    {/* None option */}
                    <button
                      onClick={() => handleCameraChange('none')}
                      className={`relative aspect-square rounded-lg border-2 transition-all flex items-center justify-center ${
                        camera === 'none'
                          ? 'border-cyan-500 bg-cyan-900/30'
                          : 'border-zinc-700 bg-zinc-800/50 hover:border-cyan-500/50'
                      }`}
                    >
                      <div className="text-center">
                        <svg className="w-6 h-6 mx-auto text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"/>
                        </svg>
                        <span className="text-[8px] text-zinc-500 block mt-1">None</span>
                      </div>
                      {camera === 'none' && (
                        <div className="absolute top-1 right-1 w-3 h-3 bg-cyan-500 rounded-full flex items-center justify-center">
                          <svg className="w-2 h-2 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/>
                          </svg>
                        </div>
                      )}
                    </button>
                    
                    {/* Camera presets */}
                    {CAMERAS.filter(c => c.id !== 'none' && c.id !== 'custom').map(cam => (
                      <button
                        key={cam.id}
                        onClick={() => handleCameraChange(cam.id)}
                        className={`relative aspect-square rounded-lg border-2 transition-all overflow-hidden group ${
                          camera === cam.id
                            ? 'border-cyan-500 ring-2 ring-cyan-500/30'
                            : 'border-zinc-700 hover:border-cyan-500/50'
                        }`}
                        title={`${cam.label}\n${cam.characteristics}`}
                      >
                        {cameraThumbnails[cam.id] ? (
                          <img 
                            src={cameraThumbnails[cam.id]} 
                            alt={cam.label}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                            <span className="text-[10px] text-zinc-600 text-center px-1 leading-tight">{cam.label.split(' ').slice(0, 2).join(' ')}</span>
                          </div>
                        )}
                        {/* Label overlay */}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-1">
                          <span className="text-[7px] text-white leading-tight block truncate">{cam.label}</span>
                        </div>
                        {/* Selected indicator */}
                        {camera === cam.id && (
                          <div className="absolute top-1 right-1 w-4 h-4 bg-cyan-500 rounded-full flex items-center justify-center">
                            <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/>
                            </svg>
                          </div>
                        )}
                      </button>
                    ))}
                    
                    {/* Custom option */}
                    <button
                      onClick={() => handleCameraChange('custom')}
                      className={`relative aspect-square rounded-lg border-2 border-dashed transition-all flex items-center justify-center ${
                        camera === 'custom'
                          ? 'border-cyan-500 bg-cyan-900/30'
                          : 'border-zinc-700 bg-zinc-800/50 hover:border-cyan-500/50'
                      }`}
                    >
                      <div className="text-center">
                        <svg className="w-6 h-6 mx-auto text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                        </svg>
                        <span className="text-[8px] text-zinc-500 block mt-1">Custom</span>
                      </div>
                      {camera === 'custom' && (
                        <div className="absolute top-1 right-1 w-3 h-3 bg-cyan-500 rounded-full flex items-center justify-center">
                          <svg className="w-2 h-2 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/>
                          </svg>
                        </div>
                      )}
                    </button>
                  </div>
                  
                  {/* Intensity slider in gallery mode */}
                  <div className="flex items-center gap-3 pt-2 border-t border-cyan-500/10">
                    <label className="text-[10px] text-zinc-500 uppercase tracking-wider whitespace-nowrap">
                      Intensity: <span className="text-cyan-400">{cameraIntensity}%</span>
                    </label>
                    <input 
                      type="range" 
                      min="10" 
                      max="100" 
                      step="5"
                      value={cameraIntensity}
                      onChange={(e) => handleCameraIntensityChange(parseInt(e.target.value))}
                      disabled={camera === 'none'}
                      className="flex-1 accent-cyan-500 disabled:opacity-30"
                    />
                  </div>
                  
                  {result && camera !== 'none' && (
                    <span className="text-[9px] text-cyan-400">Live update enabled</span>
                  )}
                </div>
              )}
              
              {/* DROPDOWN VIEW */}
              {cameraViewMode === 'dropdown' && (
                <>
                  {/* Thumbnail preview if available */}
                  {camera !== 'none' && camera !== 'custom' && cameraThumbnails[camera] && (
                    <div className="flex items-center gap-3 mb-3 bg-zinc-900/50 rounded-lg p-2 border border-cyan-500/10">
                      <img 
                        src={cameraThumbnails[camera]} 
                        alt={CAMERAS.find(c => c.id === camera)?.label || camera}
                        className="w-16 h-16 rounded-lg object-cover border border-cyan-500/30"
                      />
                      <div>
                        <div className="text-xs text-cyan-300 font-medium">{CAMERAS.find(c => c.id === camera)?.label}</div>
                        <div className="text-[9px] text-zinc-500 mt-1">Visual preview at 100% intensity</div>
                      </div>
                    </div>
                  )}
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Camera/Film Stock</label>
                      <select 
                        value={camera} 
                        onChange={(e) => handleCameraChange(e.target.value)}
                        className="w-full bg-zinc-900 border border-cyan-500/30 rounded-lg p-3 text-sm focus:ring-1 focus:ring-cyan-600 outline-none transition-all"
                      >
                        {CAMERAS.map(c => (
                          <option key={c.id} value={c.id}>
                            {cameraThumbnails[c.id] ? '🖼️ ' : ''}{c.label}
                          </option>
                        ))}
                      </select>
                      {result && camera !== 'none' && (
                        <span className="text-[9px] text-cyan-400">Live update enabled</span>
                      )}
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">
                        Intensity: <span className="text-cyan-400">{cameraIntensity}%</span>
                      </label>
                      <input 
                        type="range" 
                        min="10" 
                        max="100" 
                        step="5"
                        value={cameraIntensity}
                        onChange={(e) => handleCameraIntensityChange(parseInt(e.target.value))}
                        disabled={camera === 'none'}
                        className="w-full accent-cyan-500 disabled:opacity-30"
                      />
                      <div className="flex justify-between text-[8px] text-zinc-600">
                        <span>Subtle hint</span>
                        <span>Dominant</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
              
              {/* Show characteristics preview for selected preset */}
              {camera !== 'none' && camera !== 'custom' && (
                <div className="bg-zinc-900/50 rounded-lg p-3 border border-cyan-500/10">
                  <div className="text-[9px] text-zinc-500 uppercase tracking-wider mb-1">Preview:</div>
                  <p className="text-[11px] text-cyan-300/80 italic">
                    {CAMERAS.find(c => c.id === camera)?.characteristics}
                  </p>
                </div>
              )}
            
            {/* Saved Camera Presets / Favorites */}
            <div className="border-t border-cyan-500/10 pt-3 mt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-zinc-500 uppercase tracking-wider flex items-center gap-1">
                  <svg className="w-3 h-3 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                  </svg>
                  My Favorites
                </span>
                {camera !== 'none' && (
                  <button
                    onClick={() => setShowSaveCameraPreset(!showSaveCameraPreset)}
                    className="text-[9px] text-cyan-400 hover:text-cyan-300 transition-colors flex items-center gap-1"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                    </svg>
                    SAVE CURRENT
                  </button>
                )}
              </div>
              
              {/* Save preset input */}
              {showSaveCameraPreset && (
                <div className="flex items-center gap-2 mb-2 animate-in fade-in slide-in-from-top-2">
                  <input
                    type="text"
                    value={newCameraPresetName}
                    onChange={(e) => setNewCameraPresetName(e.target.value)}
                    placeholder="Preset name (e.g., 'Moody Portra')"
                    className="flex-1 bg-zinc-900 border border-cyan-500/30 rounded-lg px-3 py-1.5 text-xs focus:ring-1 focus:ring-cyan-600 outline-none"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveCameraPreset();
                      if (e.key === 'Escape') {
                        setShowSaveCameraPreset(false);
                        setNewCameraPresetName('');
                      }
                    }}
                    autoFocus
                  />
                  <button
                    onClick={saveCameraPreset}
                    disabled={!newCameraPresetName.trim()}
                    className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-30 rounded-lg text-[10px] font-semibold transition-colors"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setShowSaveCameraPreset(false);
                      setNewCameraPresetName('');
                    }}
                    className="px-2 py-1.5 bg-zinc-700 hover:bg-zinc-600 rounded-lg text-[10px] transition-colors"
                  >
                    ✕
                  </button>
                </div>
              )}
              
              {/* Saved presets list */}
              {savedCameraPresets.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {savedCameraPresets.map(preset => {
                    const presetCamera = CAMERAS.find(c => c.id === preset.cameraId);
                    const displayName = preset.cameraId === 'custom' ? preset.customCamera : presetCamera?.label;
                    const intensityLabel = preset.intensity <= 25 ? 'S' : preset.intensity <= 50 ? 'M' : preset.intensity <= 75 ? 'H' : 'D';
                    
                    return (
                      <div
                        key={preset.id}
                        className="group flex items-center gap-1 bg-zinc-800/80 hover:bg-cyan-900/40 border border-cyan-500/20 hover:border-cyan-500/40 rounded-lg px-2 py-1 cursor-pointer transition-all"
                        onClick={() => loadCameraPreset(preset)}
                      >
                        <span className="text-[10px] text-cyan-300">{preset.name}</span>
                        <span className="text-[8px] text-zinc-500 bg-zinc-900/50 px-1 rounded">{intensityLabel}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteCameraPreset(preset.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 transition-all ml-1"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                          </svg>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[9px] text-zinc-600 italic">No saved presets yet. Select a camera and click "Save Current".</p>
              )}
            </div>
            
            {/* Custom camera input */}
            {camera === 'custom' && (
              <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center gap-2 text-[10px] text-cyan-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                  </svg>
                  <span>AI will research this camera/film online</span>
                  {researchingStyle && (
                    <div className="w-3 h-3 border-2 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin ml-2" />
                  )}
                </div>
                <input 
                  placeholder="e.g., Mamiya RZ67, Kodak Vision3 500T, Sony A7S III..." 
                  value={customCamera}
                  onChange={e => handleCustomCameraChange(e.target.value)}
                  className="w-full bg-zinc-900 border border-cyan-500/30 rounded-lg p-3 text-sm focus:ring-1 focus:ring-cyan-600 outline-none"
                />
                {customCamera.trim() && styleCache[`camera_${customCamera.toLowerCase().trim()}`] && (
                  <div className="text-[10px] text-green-400 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
                    </svg>
                    Camera characteristics cached
                  </div>
                )}
              </div>
            )}
            
            <p className="text-[9px] text-zinc-600">Adds color grading, grain, and tonal characteristics to your prompt.</p>
            </section>
          )}

          {(photographer === 'custom' || style === 'custom') && (
            <section className="space-y-4 animate-in fade-in slide-in-from-top-2 bg-purple-900/10 border border-purple-500/20 rounded-xl p-4">
              <div className="flex items-center gap-2 text-[10px] text-purple-400 uppercase tracking-wider">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
                <span>AI will research style characteristics online</span>
                {researchingStyle && (
                  <div className="w-3 h-3 border-2 border-purple-400/30 border-t-purple-400 rounded-full animate-spin ml-2" />
                )}
              </div>
              {photographer === 'custom' && (
                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider">Photographer Name</label>
                <input 
                    placeholder="e.g., Annie Leibovitz, Helmut Newton..." 
                  value={customPhotographer}
                  onChange={e => setCustomPhotographer(e.target.value)}
                    className="w-full bg-zinc-900 border border-purple-500/30 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none"
                  />
                  {customPhotographer.trim() && styleCache[`photographer_${customPhotographer.toLowerCase().trim()}`] && (
                    <div className="text-[10px] text-green-400 flex items-center gap-1 mt-1">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
                      </svg>
                      Style cached
                    </div>
                  )}
                </div>
              )}
              {style === 'custom' && (
                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider">Visual Style</label>
                <input 
                    placeholder="e.g., Film Noir, Cyberpunk, Art Deco..." 
                  value={customStyle}
                  onChange={e => setCustomStyle(e.target.value)}
                    className="w-full bg-zinc-900 border border-purple-500/30 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none"
                  />
                  {customStyle.trim() && styleCache[`style_${customStyle.toLowerCase().trim()}`] && (
                    <div className="text-[10px] text-green-400 flex items-center gap-1 mt-1">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
                      </svg>
                      Style cached
                    </div>
                  )}
                </div>
              )}
              <p className="text-[9px] text-zinc-600">Your prompt will be enhanced with the researched style characteristics while preserving its original content.</p>
            </section>
          )}

          {getColumnWidgets('left').some(w => w.id === 'budget-settings') && (
          <section className={`p-4 bg-zinc-900/50 rounded-xl border border-white/5 space-y-4 transition-all ${!isWidgetVisible('budget-settings') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('left').findIndex(w => w.id === 'budget-settings') }}>
            <h3 className="text-[10px] text-zinc-400 uppercase tracking-wider font-semibold mb-2">⚙️ Budget & Options</h3>
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-400">Character Budget: <span className="text-white font-mono">{budget}</span></span>
              <input 
                type="range" min="500" max="4000" step="100" 
                value={budget} onChange={(e) => setBudget(parseInt(e.target.value))}
                className="accent-purple-600 w-32"
              />
            </div>
            <div className="flex items-center gap-3">
              <input 
                type="checkbox" id="techVocab" checked={useTechVocab} 
                onChange={e => setUseTechVocab(e.target.checked)}
                className="w-4 h-4 rounded border-white/10 bg-zinc-800 text-purple-600 focus:ring-0"
              />
              <label htmlFor="techVocab" className="text-xs text-zinc-400 cursor-pointer">Inject technical vocabulary (Advanced)</label>
            </div>
          </section>
          )}

          {/* Surprise Me Section */}
          {getColumnWidgets('left').some(w => w.id === 'surprise-me') && (
          <div className={`p-4 bg-gradient-to-r from-amber-950/30 to-orange-950/30 border border-amber-500/20 rounded-xl space-y-3 transition-all ${!isWidgetVisible('surprise-me') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('left').findIndex(w => w.id === 'surprise-me') }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
                </svg>
                <span className="text-xs text-amber-400 font-semibold uppercase tracking-wider">✨ AI Learns Your Taste</span>
              </div>
          <button 
                onClick={() => setShowLikesModal(true)}
                className="text-[10px] text-amber-400/70 hover:text-amber-400 transition-colors"
          >
                {likedPrompts.length} LIKED
          </button>
            </div>
            <p className="text-[10px] text-zinc-500">Like prompts you enjoy, then click Surprise Me for AI-generated ideas based on your preferences</p>
            <button 
              disabled={surpriseLoading || !apiKey || likedPrompts.length === 0}
              onClick={generateSurprise}
              className="w-full bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 disabled:opacity-30 py-3 rounded-xl font-bold tracking-widest text-xs transition-all shadow-lg shadow-amber-900/20 flex items-center justify-center gap-2"
            >
              {surpriseLoading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/>
                  </svg>
                  SURPRISE ME
                </>
              )}
            </button>
          </div>
          )}

          {/* Quick Modifiers (left column when in left) */}
          {getColumnWidgets('left').some(w => w.id === 'quick-modifiers') && (
          <section className={`space-y-4 bg-zinc-900/30 border border-white/5 rounded-xl p-4 transition-all ${!isWidgetVisible('quick-modifiers') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('left').findIndex(w => w.id === 'quick-modifiers') }}>
            <div className="flex justify-between items-center">
              <h3 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">⚡ Surgical Modifiers</h3>
              <button onClick={() => openQMModal()} className="text-[10px] text-purple-400 hover:text-purple-300 transition-colors">+ NEW MODIFIER</button>
            </div>
            <div className="flex flex-wrap gap-1">
              <button onClick={() => setSelectedQMFolder('All')} className={`px-2 py-1 rounded text-[10px] transition-all ${selectedQMFolder === 'All' ? 'bg-purple-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}>All</button>
              {qmFolders.map(folder => (
                <button key={folder} onClick={() => setSelectedQMFolder(folder)} className={`px-2 py-1 rounded text-[10px] transition-all ${selectedQMFolder === folder ? 'bg-purple-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'}`}>{folder}</button>
              ))}
              <div className="flex items-center gap-1">
                <input type="text" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder="+ folder" className="w-16 px-2 py-1 bg-zinc-800 border border-white/10 rounded text-[10px] outline-none focus:border-purple-500" onKeyDown={(e) => { if (e.key === 'Enter' && newFolderName.trim() && !qmFolders.includes(newFolderName.trim())) { setQmFolders(prev => [...prev, newFolderName.trim()]); setNewFolderName(''); } }} />
              </div>
            </div>
            {batchQueueModifiers.length > 0 && (
              <div className="flex items-center gap-2 p-2 bg-purple-900/20 border border-purple-500/30 rounded-lg">
                <span className="text-[10px] text-purple-400">Batch: {batchQueueModifiers.length}</span>
                <button onClick={applyBatchModifiers} disabled={!result || loading} className="px-2 py-1 rounded text-[10px] font-semibold bg-purple-600 hover:bg-purple-500 disabled:opacity-30">
                  Apply All
                </button>
                <button onClick={() => setBatchQueueModifiers([])} className="px-2 py-1 rounded text-[10px] text-zinc-400 hover:text-white">Clear</button>
              </div>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-5">
              {qms.filter(qm => selectedQMFolder === 'All' || qm.folder === selectedQMFolder || (!qm.folder && selectedQMFolder === 'Default')).sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' })).map(qm => (
                <div key={qm.id} className={`flex flex-col items-center gap-1.5 shrink-0 ${draggedQMId === qm.id ? 'opacity-50' : ''}`} draggable onDragStart={(e) => handleQMDragStart(e, qm.id)} onDragOver={handleQMDragOver} onDrop={(e) => handleQMDrop(e, qm.id)}>
                  <button onClick={() => applyQM(qm)} disabled={!result || loading} className="bg-zinc-900 border border-white/10 hover:border-purple-600/50 hover:bg-purple-900/20 px-4 py-2 rounded-full text-xs transition-all disabled:opacity-30 cursor-grab active:cursor-grabbing">
                    {qm.label}{qm.folder && <span className="ml-1 text-[8px] text-zinc-500">({qm.folder})</span>}{qm.library && qm.library.length > 0 && <span className="ml-1 text-[8px] text-purple-400" title={`${qm.library.length} variations — randomizes each apply`}>🎲</span>}
                  </button>
                  <div className="flex gap-1 justify-center">
                    <button onClick={(e) => { e.stopPropagation(); if (detectTemplateVars(qm.instruction).length === 0) setBatchQueueModifiers(prev => prev.includes(qm.id) ? prev.filter(id => id !== qm.id) : [...prev, qm.id]); }} title={batchQueueModifiers.includes(qm.id) ? 'Remove from batch' : 'Add to batch'} className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${batchQueueModifiers.includes(qm.id) ? 'bg-purple-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-green-400'}`}>+</button>
                    <button onClick={() => openQMModal(qm)} className="px-1.5 py-0.5 rounded text-[9px] bg-zinc-800 text-zinc-400 hover:text-purple-400">EDIT</button>
                    <button onClick={() => deleteQM(qm.id)} className="px-1.5 py-0.5 rounded text-[9px] bg-zinc-800 text-zinc-400 hover:text-red-400">DEL</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
          )}
        </div>

        {/* Output Column - order respects widgetOrder */}
        <div className="lg:col-span-7 flex flex-col gap-8">
          {/* Sticky Generate Buttons - Always Visible */}
          <div className="sticky top-4 z-30 bg-black/90 backdrop-blur-xl p-3 rounded-xl border border-white/10 shadow-2xl">
            <div className="grid grid-cols-2 gap-3">
              <button 
                disabled={!image || loading || !getCurrentApiKey()}
                onClick={generatePrompt}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-30 py-3 rounded-xl font-bold tracking-widest text-xs transition-all shadow-lg shadow-purple-900/20 flex items-center justify-center gap-2"
              >
                {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                    </svg>
                    IMAGE PROMPT
                  </>
                )}
              </button>
              <button 
                disabled={!image || !getCurrentApiKey()}
                onClick={openRoleplayCardModal}
                className="w-full bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 disabled:opacity-30 py-3 rounded-xl font-bold tracking-widest text-xs transition-all shadow-lg shadow-pink-900/20 flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
                </svg>
                CHARACTER CARD
              </button>
            </div>
            {!image && <p className="text-[10px] text-zinc-500 text-center mt-2">Upload or paste an image to enable</p>}
          </div>
          
          {/* Cross-column: photographer, budget, surprise-me when in right column */}
          {getColumnWidgets('right').some(w => w.id === 'photographer-style') && (
          <section className={`grid grid-cols-2 gap-4 bg-zinc-900/30 border border-white/5 rounded-xl p-4 transition-all ${!isWidgetVisible('photographer-style') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'photographer-style') }}>
            <div className="col-span-2 mb-2"><h3 className="text-[10px] text-zinc-400 uppercase tracking-wider font-semibold">📸 Photographer & Style</h3></div>
            <div className="space-y-2">
              <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Photographer Influence</label>
              <select value={photographer} onChange={(e) => setPhotographer(e.target.value)} className="w-full bg-zinc-900 border border-white/10 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none transition-all">
                {PHOTOGRAPHERS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Artistic Style</label>
              <select value={style} onChange={(e) => setStyle(e.target.value)} className="w-full bg-zinc-900 border border-white/10 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none transition-all">
                {STYLES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
          </section>
          )}
          {getColumnWidgets('right').some(w => w.id === 'budget-settings') && (
          <section className={`p-4 bg-zinc-900/50 rounded-xl border border-white/5 space-y-4 transition-all ${!isWidgetVisible('budget-settings') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'budget-settings') }}>
            <h3 className="text-[10px] text-zinc-400 uppercase tracking-wider font-semibold mb-2">⚙️ Budget & Options</h3>
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-400">Character Budget: <span className="text-white font-mono">{budget}</span></span>
              <input type="range" min="500" max="4000" step="100" value={budget} onChange={(e) => setBudget(parseInt(e.target.value))} className="accent-purple-600 w-32" />
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" id="techVocabRight" checked={useTechVocab} onChange={e => setUseTechVocab(e.target.checked)} className="w-4 h-4 rounded border-white/10 bg-zinc-800 text-purple-600 focus:ring-0" />
              <label htmlFor="techVocabRight" className="text-xs text-zinc-400 cursor-pointer">Inject technical vocabulary (Advanced)</label>
            </div>
          </section>
          )}
          {getColumnWidgets('right').some(w => w.id === 'surprise-me') && (
          <div className={`p-4 bg-gradient-to-r from-amber-950/30 to-orange-950/30 border border-amber-500/20 rounded-xl space-y-3 transition-all ${!isWidgetVisible('surprise-me') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'surprise-me') }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/></svg>
                <span className="text-xs text-amber-400 font-semibold uppercase tracking-wider">✨ AI Learns Your Taste</span>
              </div>
              <button onClick={() => setShowLikesModal(true)} className="text-[10px] text-amber-400/70 hover:text-amber-400 transition-colors">{likedPrompts.length} LIKED</button>
            </div>
            <p className="text-[10px] text-zinc-500">Like prompts you enjoy, then click Surprise Me for AI-generated ideas based on your preferences</p>
            <button disabled={surpriseLoading || !apiKey || likedPrompts.length === 0} onClick={generateSurprise} className="w-full bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 disabled:opacity-30 py-3 rounded-xl font-bold tracking-widest text-xs transition-all shadow-lg shadow-amber-900/20 flex items-center justify-center gap-2">
              {surpriseLoading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/></svg> SURPRISE ME</>}
            </button>
          </div>
          )}
          {cameraInRightColumn && (
          <section className={`bg-gradient-to-r from-cyan-950/30 to-blue-950/30 border border-cyan-500/20 rounded-xl p-4 space-y-4 transition-all ${!isWidgetVisible('camera-simulation') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'camera-simulation') }}>
            <h3 className="text-[10px] text-cyan-400 uppercase tracking-wider font-semibold">🎞️ Camera / Film Simulation</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Camera/Film Stock</label>
                <select value={camera} onChange={(e) => handleCameraChange(e.target.value)} className="w-full bg-zinc-900 border border-cyan-500/30 rounded-lg p-3 text-sm focus:ring-1 focus:ring-cyan-600 outline-none transition-all">
                  {CAMERAS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Intensity: <span className="text-cyan-400">{cameraIntensity}%</span></label>
                <input type="range" min="10" max="100" step="5" value={cameraIntensity} onChange={(e) => handleCameraIntensityChange(parseInt(e.target.value))} disabled={camera === 'none'} className="w-full accent-cyan-500 disabled:opacity-30" />
              </div>
            </div>
            {camera === 'custom' && (
              <input placeholder="e.g., Mamiya RZ67, Kodak Vision3 500T..." value={customCamera} onChange={e => handleCustomCameraChange(e.target.value)} className="w-full bg-zinc-900 border border-cyan-500/30 rounded-lg p-3 text-sm focus:ring-1 focus:ring-cyan-600 outline-none" />
            )}
          </section>
          )}
          
          <section className="space-y-4" style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'output-result') >= 0 ? getColumnWidgets('right').findIndex(w => w.id === 'output-result') : 999 }}>
            <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest border-l-2 border-pink-600 pl-3 flex justify-between items-center">
              Extracted Reconstruction Prompt
              <div className="flex items-center gap-3">
              {result && (
                  <>
                    <button 
                      onClick={() => {
                        const isLiked = likedPrompts.some(x => x.prompt === result);
                        if (isLiked) {
                          const idx = likedPrompts.findIndex(x => x.prompt === result);
                          removeLike(idx);
                        } else {
                          likeCurrentPrompt();
                        }
                      }}
                      className={`text-[10px] transition-colors flex items-center gap-1 ${likedPrompts.some(x => x.prompt === result) ? 'text-pink-400' : 'hover:text-pink-400'}`}
                      title={likedPrompts.some(x => x.prompt === result) ? 'Unlike' : 'Like this prompt to teach AI your preferences'}
                    >
                      <svg className="w-4 h-4" fill={likedPrompts.some(x => x.prompt === result) ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
                      </svg>
                      {likedPrompts.some(x => x.prompt === result) ? 'LIKED' : 'LIKE'}
                    </button>
                <button 
                  onClick={() => {navigator.clipboard.writeText(result)}}
                  className="text-[10px] hover:text-white transition-colors"
                >
                      COPY
                </button>
                  </>
              )}
              </div>
            </h2>
            <div className="bg-zinc-900 border border-white/10 rounded-xl min-h-[16rem] relative group">
              {result ? (
                <textarea 
                  value={result}
                  onChange={(e) => setResult(e.target.value)}
                  className="w-full h-full min-h-[16rem] bg-transparent text-sm text-zinc-300 leading-relaxed font-mono selection:bg-pink-500/20 p-6 resize-none outline-none focus:ring-1 focus:ring-purple-600/50 rounded-xl"
                  spellCheck={false}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-zinc-700 pointer-events-none italic text-sm">
                  Waiting for visual data input...
                </div>
              )}
            </div>

            {/* Reset to original - prominent, right under the prompt */}
            {originalPrompt && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setResult(originalPrompt)}
                  disabled={result === originalPrompt}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    result === originalPrompt
                      ? 'bg-zinc-800/50 border border-zinc-600/50 text-zinc-500 cursor-default'
                      : 'bg-amber-600/30 border border-amber-500/40 text-amber-400 hover:bg-amber-600/50'
                  }`}
                  title={result === originalPrompt ? 'Prompt unchanged from original' : 'Restore the prompt as it was when first generated'}
                >
                  ↩ Reset to original prompt
                </button>
                {result === originalPrompt && <span className="text-[10px] text-zinc-600">(no changes)</span>}
              </div>
            )}

            {result && (
              <div className="space-y-3">
                {/* Character count and token estimates */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className={`${result.length > budget ? 'text-red-400 font-semibold' : result.length > budget * 0.9 ? 'text-amber-400' : 'text-zinc-500'}`}>
                    {result.length} / {budget} chars
                    {result.length >= budget && <span className="ml-1">(at limit)</span>}
                  </div>
                  {/* Token Counter (Feature 17) */}
                  <div className="flex gap-3 text-[10px]">
                    <span className="text-zinc-600">Tokens:</span>
                    <span className="text-blue-400">SDXL: ~{estimateTokens(result).sdxl}</span>
                    <span className="text-purple-400">MJ: ~{estimateTokens(result).midjourney}</span>
                    <span className="text-green-400">DALL-E: ~{estimateTokens(result).dalle}</span>
                  </div>
                </div>
                
                {/* Action buttons row */}
                <div className="flex flex-wrap gap-2">
                  {/* Rating (Feature 16) */}
                  <div className="flex items-center gap-1 bg-zinc-800/50 rounded-lg px-2 py-1">
                    <span className="text-[10px] text-zinc-500 mr-1">Rate:</span>
                    {[1, 2, 3, 4, 5].map(star => {
                      const currentRating = [...promptRatings].reverse().find(r => r.prompt === result)?.rating;
                      const filled = currentRating != null && star <= currentRating;
                      return (
                        <button
                          key={star}
                          onClick={() => ratePrompt(star as 1|2|3|4|5)}
                          className={`transition-colors ${filled ? 'text-yellow-400' : 'text-zinc-600 hover:text-yellow-400'}`}
                        >
                          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                          </svg>
                        </button>
                      );
                    })}
                  </div>
                  
                  {/* Variations (Feature 10) */}
                  <button
                    onClick={generateVariations}
                    disabled={variationsLoading}
                    className="px-3 py-1 bg-blue-600/20 border border-blue-500/30 rounded-lg text-[10px] text-blue-400 hover:bg-blue-600/30 transition-all disabled:opacity-50"
                  >
                    {variationsLoading ? '...' : '✨ Variations'}
                  </button>
                  
                  {/* Merge (Feature 12) */}
                  <button
                    onClick={() => setShowMergeModal(true)}
                    className="px-3 py-1 bg-purple-600/20 border border-purple-500/30 rounded-lg text-[10px] text-purple-400 hover:bg-purple-600/30 transition-all"
                  >
                    🔀 Merge
                  </button>
                  
                  {/* Extract Elements - NEW */}
                  <button
                    onClick={() => {
                      setShowExtractModal(true);
                      extractElementsFromPrompt(result, image || undefined);
                    }}
                    disabled={extracting}
                    className="px-3 py-1 bg-emerald-600/20 border border-emerald-500/30 rounded-lg text-[10px] text-emerald-400 hover:bg-emerald-600/30 transition-all disabled:opacity-50"
                  >
                    {extracting ? '...' : '📦 Extract'}
                  </button>
                  
                  {/* Element Library - NEW */}
                  <button
                    onClick={() => setShowElementLibrary(true)}
                    className="px-3 py-1 bg-cyan-600/20 border border-cyan-500/30 rounded-lg text-[10px] text-cyan-400 hover:bg-cyan-600/30 transition-all"
                  >
                    📚 Library ({promptElements.length})
                  </button>
                  
                  {/* Inject Elements Toggle - NEW */}
                  {promptElements.length > 0 && (
                    <button
                      onClick={() => setShowInjectPanel(!showInjectPanel)}
                      className={`px-3 py-1 border rounded-lg text-[10px] transition-all ${
                        showInjectPanel 
                          ? 'bg-teal-600/30 border-teal-500/50 text-teal-300' 
                          : 'bg-teal-600/20 border-teal-500/30 text-teal-400 hover:bg-teal-600/30'
                      }`}
                    >
                      💉 Inject
                    </button>
                  )}
                  
                  {/* View Ratings */}
                  {promptRatings.length > 0 && (
                    <button
                      onClick={() => setShowRatingsModal(true)}
                      className="px-3 py-1 bg-yellow-600/20 border border-yellow-500/30 rounded-lg text-[10px] text-yellow-400 hover:bg-yellow-600/30 transition-all"
                    >
                      ⭐ History ({promptRatings.length})
                    </button>
                  )}
                </div>
                
                {/* Camera angle buttons */}
                <div className="space-y-1.5">
                  <span className="text-[9px] text-zinc-500 uppercase tracking-wider block">Camera angle:</span>
                  <div className="flex flex-wrap gap-1">
                    {CAMERA_ANGLES.map(angle => (
                      <button
                        key={angle.id}
                        onClick={() => applyCameraAngle(angle)}
                        disabled={applyingCameraAngle || !result || !getCurrentApiKey()}
                        className="px-2 py-1 rounded text-[9px] bg-zinc-800/80 border border-white/5 hover:border-amber-500/40 hover:bg-amber-900/20 text-zinc-400 hover:text-amber-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        title={!getCurrentApiKey() ? 'Set API key to use' : `${angle.label} (${angle.degrees}°) — AI rewrites prompt for this angle`}
                      >
                        {angle.label}
                      </button>
                    ))}
                  </div>
                  {applyingCameraAngle && <span className="text-[9px] text-amber-400">Updating prompt for angle…</span>}
                </div>
                
                {/* Generate Image button */}
                {aiProvider === 'grok' && (
                <div className="flex flex-wrap gap-2 items-center">
                  <button
                    onClick={generateImageFromPrompt}
                    disabled={imageGenerating || !result || !apiKey}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2"
                  >
                    {imageGenerating ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                      </svg>
                    )}
                    {imageGenerating ? 'Generating...' : '🎨 Generate Image'}
                  </button>
                  <button
                    onClick={() => {
                      if (result) {
                        navigator.clipboard.writeText(result);
                        window.open('https://grok.com/imagine', '_blank');
                      }
                    }}
                    disabled={!result}
                    className="px-4 py-2 bg-zinc-700 hover:bg-zinc-600 disabled:opacity-50 rounded-lg text-xs font-semibold transition-colors"
                    title="Copy prompt and open grok.com/imagine — paste (Cmd+V) there for exact grok.com quality"
                  >
                    Open in grok.com/imagine
                  </button>
                  <span className="text-[10px] text-zinc-500" title={`Chat: ${getGrokModel(true)} | Image: ${grokImageModel}`}>
                    {grokImageModel === 'grok-imagine-image-pro' ? 'Pro (~$0.07)' : 'Standard (~$0.02)'} · {grokImageModel}
                  </span>
                </div>
                )}
                
                {/* Generated image preview */}
                {generatedImage && (
                <div className="relative rounded-xl overflow-hidden border border-amber-500/20 bg-zinc-900/50">
                  <img src={generatedImage} alt="Generated" className="w-full max-h-80 object-contain" />
                  <div className="absolute top-2 right-2 flex gap-1">
                    <button
                      onClick={() => {
                        const a = document.createElement('a');
                        a.href = generatedImage;
                        a.download = 'artistic-visionary-generated.jpg';
                        a.click();
                      }}
                      className="px-2 py-1 bg-black/80 hover:bg-amber-600 rounded text-[10px] font-semibold"
                    >
                      Download
                    </button>
                    <button
                      onClick={() => setGeneratedImage(null)}
                      className="px-2 py-1 bg-black/80 hover:bg-red-600 rounded text-[10px] font-semibold"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                )}
                
                {/* Inject Elements Panel - NEW */}
                {showInjectPanel && promptElements.length > 0 && isWidgetVisible('prompt-library') && (
                  <div className="p-4 bg-gradient-to-r from-teal-950/30 to-cyan-950/30 border border-teal-500/20 rounded-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-teal-400 font-semibold uppercase tracking-wider">💉 Select Elements to Inject</span>
                      <button 
                        onClick={() => setShowInjectPanel(false)}
                        className="text-zinc-500 hover:text-white"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                        </svg>
                      </button>
                    </div>
                    
                    {/* Quick category filters */}
                    <div className="flex flex-wrap gap-1">
                      {['all', ...ELEMENT_CATEGORIES.map(c => c.id)].slice(0, 8).map(cat => (
                        <button
                          key={cat}
                          onClick={() => setElementLibraryFilter(cat as any)}
                          className={`px-2 py-1 rounded text-[9px] transition-all ${
                            elementLibraryFilter === cat 
                              ? 'bg-teal-600 text-white' 
                              : 'bg-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {cat === 'all' ? 'All' : ELEMENT_CATEGORIES.find(c => c.id === cat)?.icon || cat}
                        </button>
                      ))}
                    </div>
                    
                    {/* Element selection grid */}
                    <div className="max-h-48 overflow-y-auto space-y-2 pr-2">
                      {getFilteredElements().map(elem => (
                        <label 
                          key={elem.id}
                          className={`flex items-start gap-3 p-2 rounded-lg cursor-pointer transition-all ${
                            selectedElementsToInject.includes(elem.id)
                              ? 'bg-teal-600/20 border border-teal-500/30'
                              : 'bg-zinc-800/50 border border-transparent hover:border-teal-500/20'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selectedElementsToInject.includes(elem.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedElementsToInject(prev => [...prev, elem.id]);
                              } else {
                                setSelectedElementsToInject(prev => prev.filter(id => id !== elem.id));
                              }
                            }}
                            className="mt-1 w-4 h-4 rounded border-white/10 bg-zinc-800 text-teal-600 focus:ring-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs">{ELEMENT_CATEGORIES.find(c => c.id === elem.category)?.icon}</span>
                              <span className="text-xs text-white font-medium truncate">{elem.label}</span>
                            </div>
                            <p className="text-[10px] text-zinc-500 line-clamp-1 mt-0.5">{elem.value}</p>
                          </div>
                          {elem.thumbnail && (
                            <img src={elem.thumbnail} alt="" className="w-8 h-8 rounded object-cover" />
                          )}
                        </label>
                      ))}
                    </div>
                    
                    {/* Inject button */}
                    <button
                      onClick={injectElementsIntoPrompt}
                      disabled={selectedElementsToInject.length === 0 || applyingSpecial}
                      className="w-full py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-30 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2"
                    >
                      {applyingSpecial ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                          </svg>
                          INJECT {selectedElementsToInject.length} ELEMENT{selectedElementsToInject.length !== 1 ? 'S' : ''}
                        </>
                      )}
                    </button>
                  </div>
                )}
                
                {/* Keyboard shortcuts hint */}
                <div className="text-[9px] text-zinc-600 flex gap-3">
                  <span>⌘G Generate</span>
                  <span>⌘⇧C Copy</span>
                  <span>⌘⇧V Variations</span>
                  <span>⌘↵ Apply Instructions</span>
                </div>
              </div>
            )}

            {/* Dynamically ordered widgets: Prompt Library, Special Instructions & Creative Assistant */}
            {getColumnWidgets('right')
              .filter(w => w.id === 'prompt-library' || w.id === 'special-instructions' || w.id === 'creative-assistant')
              .map(widget => {
                if (widget.id === 'special-instructions' && isWidgetVisible('special-instructions')) {
                  return (
                    <div key="special-instructions" className={`mt-4 p-4 bg-gradient-to-r from-zinc-900 to-purple-950/20 border rounded-xl space-y-3 transition-all ${result ? 'border-purple-500/20' : 'border-white/5 opacity-50'}`} style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'special-instructions') }}>
                      <label className="text-[10px] text-purple-400 uppercase tracking-wider font-semibold flex items-center gap-2">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                        </svg>
                        ✏️ Special Instructions
                      </label>
                      <div className="flex gap-2">
                        <input 
                          type="text"
                          placeholder={result ? "e.g., Change background to a luxury bedroom, add golden hour lighting..." : "Generate a prompt first..."}
                          value={specialInstructions}
                          onChange={e => setSpecialInstructions(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && specialInstructions && result && applySpecialInstructions()}
                          disabled={!result}
                          className="flex-1 bg-zinc-800 border border-white/5 rounded-lg px-3 py-2 text-sm focus:ring-1 focus:ring-purple-600 outline-none disabled:opacity-50"
                        />
                        <button
                          onClick={() => {
                            if (specialInstructions.trim() && !savedInstructions.some(s => s.text === specialInstructions.trim())) {
                              setPendingInstructionText(specialInstructions.trim());
                              setNewInstructionName(specialInstructions.trim().length > 35 ? specialInstructions.trim().slice(0, 35) + '...' : specialInstructions.trim());
                              setShowSaveInstructionName(true);
                            }
                          }}
                          disabled={!specialInstructions.trim()}
                          className="px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-700 hover:bg-zinc-600 disabled:opacity-30 transition-colors"
                          title="Save for reuse"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"/>
                          </svg>
                        </button>
                        <button
                          onClick={applySpecialInstructions}
                          disabled={!specialInstructions || applyingSpecial || !result}
                          className="px-4 py-2 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-500 disabled:opacity-30 transition-colors flex items-center gap-2"
                        >
                          {applyingSpecial ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          ) : (
                            <>
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                              </svg>
                              APPLY
                            </>
                          )}
                        </button>
                      </div>
                      {showSaveInstructionName && (
                        <div className="flex gap-2 items-center p-2 bg-zinc-800/50 rounded-lg border border-purple-500/20 animate-in fade-in slide-in-from-top-1">
                          <input
                            type="text"
                            value={newInstructionName}
                            onChange={e => setNewInstructionName(e.target.value)}
                            placeholder="Name this instruction..."
                            className="flex-1 bg-zinc-900 border border-white/10 rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-purple-500 outline-none"
                            autoFocus
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                const name = newInstructionName.trim() || pendingInstructionText.slice(0, 35);
                                setSavedInstructions(prev => [...prev, { id: `instr_${Date.now()}`, text: pendingInstructionText, name }].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })));
                                setShowSaveInstructionName(false);
                                setPendingInstructionText('');
                                setNewInstructionName('');
                              } else if (e.key === 'Escape') {
                                setShowSaveInstructionName(false);
                                setPendingInstructionText('');
                                setNewInstructionName('');
                              }
                            }}
                          />
                          <button
                            onClick={() => {
                              const name = newInstructionName.trim() || pendingInstructionText.slice(0, 35);
                              setSavedInstructions(prev => [...prev, { id: `instr_${Date.now()}`, text: pendingInstructionText, name }].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })));
                              setShowSaveInstructionName(false);
                              setPendingInstructionText('');
                              setNewInstructionName('');
                            }}
                            className="px-2 py-1 bg-purple-600 hover:bg-purple-500 rounded text-[10px] font-semibold"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => { setShowSaveInstructionName(false); setPendingInstructionText(''); setNewInstructionName(''); }}
                            className="px-2 py-1 bg-zinc-600 hover:bg-zinc-500 rounded text-[10px] font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                      {batchQueueInstructions.length > 0 && (
                        <div className="flex items-center gap-2 p-2 bg-purple-900/20 border border-purple-500/30 rounded-lg mt-2">
                          <span className="text-[10px] text-purple-400">Batch: {batchQueueInstructions.length}</span>
                          <button onClick={applyBatchInstructions} disabled={!result || applyingSpecial} className="px-2 py-1 rounded text-[10px] font-semibold bg-purple-600 hover:bg-purple-500 disabled:opacity-30">
                            Apply All
                          </button>
                          <button onClick={() => setBatchQueueInstructions([])} className="px-2 py-1 rounded text-[10px] text-zinc-400 hover:text-white">Clear</button>
                        </div>
                      )}
                      {savedInstructions.length > 0 && (
                        <div className="flex flex-wrap gap-x-4 gap-y-5 pt-2 border-t border-white/5">
                          {[...savedInstructions].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })).map(instr => (
                            <div key={instr.id} className="flex flex-col items-center gap-1.5 shrink-0">
                              {editingInstructionId === instr.id ? (
                                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                  <input
                                    type="text"
                                    value={editingInstructionName}
                                    onChange={e => setEditingInstructionName(e.target.value)}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter') {
                                        setSavedInstructions(prev => prev.map(s => s.id === instr.id ? { ...s, name: editingInstructionName.trim() || s.name } : s).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })));
                                        setEditingInstructionId(null);
                                        setEditingInstructionName('');
                                      } else if (e.key === 'Escape') {
                                        setEditingInstructionId(null);
                                        setEditingInstructionName('');
                                      }
                                    }}
                                    onBlur={() => {
                                      if (editingInstructionName.trim()) {
                                        setSavedInstructions(prev => prev.map(s => s.id === instr.id ? { ...s, name: editingInstructionName.trim() } : s).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })));
                                      }
                                      setEditingInstructionId(null);
                                      setEditingInstructionName('');
                                    }}
                                    className="min-w-[7rem] bg-zinc-900 border border-purple-500/30 rounded px-2 py-1 text-[11px] focus:ring-1 focus:ring-purple-500 outline-none"
                                    autoFocus
                                  />
                                </div>
                              ) : (
                                <>
                                  <button
                                    onClick={() => setSpecialInstructions(instr.text)}
                                    className={`px-3 py-1.5 rounded-lg text-xs transition-all border ${
                                      specialInstructions === instr.text 
                                        ? 'bg-purple-600/30 border-purple-500/50 text-purple-300' 
                                        : 'bg-zinc-800/50 border-white/5 text-zinc-400 hover:text-white hover:border-purple-500/30'
                                    }`}
                                    title={instr.text}
                                  >
                                    {instr.name}
                                  </button>
                                  <div className="flex gap-1 justify-center">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setBatchQueueInstructions(prev => 
                                          prev.includes(instr.id) ? prev.filter(id => id !== instr.id) : [...prev, instr.id]
                                        );
                                      }}
                                      title={batchQueueInstructions.includes(instr.id) ? 'Remove from batch' : 'Add to batch'}
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${batchQueueInstructions.includes(instr.id) ? 'bg-purple-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-green-400'}`}
                                    >
                                      +
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingInstructionId(instr.id);
                                        setEditingInstructionName(instr.name);
                                      }}
                                      className="px-1.5 py-0.5 rounded text-[9px] bg-zinc-800 text-zinc-400 hover:text-purple-400"
                                      title="Edit name"
                                    >
                                      ✎
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSavedInstructions(prev => prev.filter(s => s.id !== instr.id));
                                      }}
                                      className="px-1.5 py-0.5 rounded text-[9px] bg-zinc-800 text-zinc-400 hover:text-red-400"
                                      title="Remove"
                                    >
                                      ×
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="text-[10px] text-zinc-600">AI will intelligently rewrite the prompt to incorporate your changes</p>
                    </div>
                  );
                }
                
                if (widget.id === 'prompt-library' && isWidgetVisible('prompt-library')) {
                  return (
                    <div key="prompt-library" className="mt-4 p-4 bg-gradient-to-r from-cyan-950/30 to-teal-950/20 border border-cyan-500/20 rounded-xl space-y-3 transition-all" style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'prompt-library') }}>
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] text-cyan-400 uppercase tracking-wider font-semibold flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
                          </svg>
                          📚 Prompt Element Library
                        </label>
                        <span className="text-[10px] text-cyan-400/70 bg-cyan-900/30 px-2 py-0.5 rounded-full">
                          {promptElements.length} saved
                        </span>
                      </div>
                      
                      {promptElements.length > 0 ? (
                        <>
                          {/* Quick preview of recent elements */}
                          <div className="space-y-1.5 max-h-32 overflow-y-auto">
                            {promptElements.slice(0, 5).map(elem => (
                              <div 
                                key={elem.id}
                                className="flex items-center gap-2 p-2 bg-zinc-800/50 rounded-lg text-xs group"
                              >
                                {elem.thumbnail && (
                                  <img src={elem.thumbnail} alt="" className="w-8 h-8 rounded object-cover" />
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1">
                                    <span>{ELEMENT_CATEGORIES.find(c => c.id === elem.category)?.icon}</span>
                                    <span className="text-cyan-300 truncate">{elem.label}</span>
                                  </div>
                                  <p className="text-[9px] text-zinc-500 truncate">{elem.value}</p>
                                </div>
                                <button
                                  onClick={() => {
                                    if (result) {
                                      setSelectedElementsToInject([elem.id]);
                                      injectElementsIntoPrompt();
                                    }
                                  }}
                                  disabled={!result}
                                  className="opacity-0 group-hover:opacity-100 px-2 py-1 bg-teal-600 hover:bg-teal-500 disabled:opacity-30 rounded text-[9px] transition-all"
                                  title="Quick inject"
                                >
                                  💉
                                </button>
                              </div>
                            ))}
                          </div>
                          
                          {/* Action buttons */}
                          <div className="flex gap-2 pt-2 border-t border-cyan-500/10">
                            <button
                              onClick={() => setShowElementLibrary(true)}
                              className="flex-1 px-3 py-2 bg-cyan-600/20 border border-cyan-500/30 rounded-lg text-[10px] text-cyan-400 hover:bg-cyan-600/30 transition-all"
                            >
                              Browse All ({promptElements.length})
                            </button>
                            {result && (
                              <button
                                onClick={() => {
                                  setShowExtractModal(true);
                                  extractElementsFromPrompt(result, image || undefined);
                                }}
                                disabled={extracting}
                                className="flex-1 px-3 py-2 bg-emerald-600/20 border border-emerald-500/30 rounded-lg text-[10px] text-emerald-400 hover:bg-emerald-600/30 transition-all disabled:opacity-50"
                              >
                                {extracting ? '...' : '📦 Extract from Prompt'}
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="text-center py-4 text-zinc-500 text-xs">
                          <p>No saved elements yet</p>
                          <p className="text-[10px] mt-1">Generate a prompt, then use "Extract" to save reusable elements</p>
                        </div>
                      )}
                    </div>
                  );
                }
                
                if (widget.id === 'creative-assistant' && isWidgetVisible('creative-assistant')) {
                  return (
                    <div key="creative-assistant" className="mt-4 p-4 bg-gradient-to-r from-emerald-950/30 to-cyan-950/20 border border-emerald-500/20 rounded-xl space-y-3 transition-all" style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'creative-assistant') }}>
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] text-emerald-400 uppercase tracking-wider font-semibold flex items-center gap-2">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/>
                          </svg>
                          🤖 Creative Assistant
                        </label>
                        <div className="flex gap-1">
                          <button
                            onClick={() => { setAssistantMode('create'); setChatHistory([]); setCreationStep(0); }}
                            className={`px-2 py-1 rounded text-[10px] transition-all ${
                              assistantMode === 'create' 
                                ? 'bg-emerald-600 text-white' 
                                : 'bg-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            🆕 Create New
                          </button>
                          <button
                            onClick={() => setAssistantMode('modify')}
                            className={`px-2 py-1 rounded text-[10px] transition-all ${
                              assistantMode === 'modify' 
                                ? 'bg-emerald-600 text-white' 
                                : 'bg-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            ✏️ Modify
                          </button>
                          {chatHistory.length > 0 && (
                            <button
                              onClick={() => { setChatHistory([]); setCreationStep(0); }}
                              className="px-2 py-1 rounded text-[10px] bg-zinc-800 text-zinc-400 hover:text-red-400 transition-all"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      {chatHistory.length > 0 && (
                        <div 
                          ref={chatScrollRef}
                          className="max-h-40 overflow-y-auto space-y-2 pr-2 border-t border-white/5 pt-3"
                        >
                          {chatHistory.map((msg, i) => (
                            <div 
                              key={i} 
                              className={`p-2 rounded-lg text-xs ${
                                msg.role === 'user' 
                                  ? 'bg-emerald-900/30 border border-emerald-500/20 ml-4' 
                                  : 'bg-zinc-800/50 mr-4'
                              }`}
                            >
                              <span className="text-[9px] text-zinc-500 block mb-1">
                                {msg.role === 'user' ? 'You' : '🤖 Assistant'}
                              </span>
                              <p className="text-zinc-300 whitespace-pre-wrap">{msg.content}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendChatMessage()}
                          placeholder={
                            assistantMode === 'create' 
                              ? "Describe what you want to create... (e.g., 'a woman in a bedroom')"
                              : "Modify the prompt, or ask about models/settings... (e.g., 'make it more dramatic' or 'what model am I using?')"
                          }
                          disabled={chatLoading}
                          className="flex-1 bg-zinc-800 border border-emerald-500/20 rounded-lg px-3 py-2 text-sm focus:ring-1 focus:ring-emerald-600 outline-none disabled:opacity-50 placeholder:text-zinc-600"
                        />
                        <button
                          onClick={sendChatMessage}
                          disabled={!chatInput.trim() || chatLoading}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1"
                        >
                          {chatLoading ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          ) : (
                            <>
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>
                              </svg>
                              Send
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[10px] text-zinc-600">
                        {assistantMode === 'create' 
                          ? '💡 The assistant will ask questions to understand your vision, then generate a detailed prompt'
                          : '💡 Modify prompts, or ask about models, settings, and prompts'
                        }
                      </p>
                    </div>
                  );
                }
                
                return null;
              })}
          </section>

          {/* Quick Modifiers (right column when in right) */}
          {getColumnWidgets('right').some(w => w.id === 'quick-modifiers') && (
          <section className={`space-y-4 bg-zinc-900/30 border border-white/5 rounded-xl p-4 transition-all ${!isWidgetVisible('quick-modifiers') ? 'hidden' : ''}`} style={{ order: getColumnWidgets('right').findIndex(w => w.id === 'quick-modifiers') }}>
            <div className="flex justify-between items-center">
              <h3 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-widest">⚡ Surgical Modifiers</h3>
              <button 
                onClick={() => openQMModal()}
                className="text-[10px] text-purple-400 hover:text-purple-300 transition-colors"
              >
                + NEW MODIFIER
              </button>
            </div>
            
            {/* Folder Filter (Feature 22) */}
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setSelectedQMFolder('All')}
                className={`px-2 py-1 rounded text-[10px] transition-all ${
                  selectedQMFolder === 'All' ? 'bg-purple-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                All
              </button>
              {qmFolders.map(folder => (
                <button
                  key={folder}
                  onClick={() => setSelectedQMFolder(folder)}
                  className={`px-2 py-1 rounded text-[10px] transition-all ${
                    selectedQMFolder === folder ? 'bg-purple-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  {folder}
                </button>
              ))}
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="+ folder"
                  className="w-16 px-2 py-1 bg-zinc-800 border border-white/10 rounded text-[10px] outline-none focus:border-purple-500"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newFolderName.trim() && !qmFolders.includes(newFolderName.trim())) {
                      setQmFolders(prev => [...prev, newFolderName.trim()]);
                      setNewFolderName('');
                    }
                  }}
                />
              </div>
            </div>
            
            {batchQueueModifiers.length > 0 && (
              <div className="flex items-center gap-2 p-2 bg-purple-900/20 border border-purple-500/30 rounded-lg">
                <span className="text-[10px] text-purple-400">Batch: {batchQueueModifiers.length}</span>
                <button onClick={applyBatchModifiers} disabled={!result || loading} className="px-2 py-1 rounded text-[10px] font-semibold bg-purple-600 hover:bg-purple-500 disabled:opacity-30">
                  Apply All
                </button>
                <button onClick={() => setBatchQueueModifiers([])} className="px-2 py-1 rounded text-[10px] text-zinc-400 hover:text-white">Clear</button>
              </div>
            )}
            {/* QMs with drag & drop (Feature 21) */}
            <div className="flex flex-wrap gap-x-4 gap-y-5">
              {qms
                .filter(qm => selectedQMFolder === 'All' || qm.folder === selectedQMFolder || (!qm.folder && selectedQMFolder === 'Default'))
                .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
                .map(qm => (
                <div 
                  key={qm.id} 
                  className={`flex flex-col items-center gap-1.5 shrink-0 ${draggedQMId === qm.id ? 'opacity-50' : ''}`}
                  draggable
                  onDragStart={(e) => handleQMDragStart(e, qm.id)}
                  onDragOver={handleQMDragOver}
                  onDrop={(e) => handleQMDrop(e, qm.id)}
                >
                  <button 
                    onClick={() => applyQM(qm)}
                    disabled={!result || loading}
                    className="bg-zinc-900 border border-white/10 hover:border-purple-600/50 hover:bg-purple-900/20 px-4 py-2 rounded-full text-xs transition-all disabled:opacity-30 cursor-grab active:cursor-grabbing"
                  >
                    {qm.label}
                    {qm.folder && <span className="ml-1 text-[8px] text-zinc-500">({qm.folder})</span>}
                    {qm.library && qm.library.length > 0 && <span className="ml-1 text-[8px] text-purple-400" title={`${qm.library.length} variations — randomizes each apply`}>🎲</span>}
                  </button>
                  <div className="flex gap-1 justify-center">
                    <button onClick={(e) => { e.stopPropagation(); if (detectTemplateVars(qm.instruction).length === 0) setBatchQueueModifiers(prev => prev.includes(qm.id) ? prev.filter(id => id !== qm.id) : [...prev, qm.id]); }} title={batchQueueModifiers.includes(qm.id) ? 'Remove from batch' : 'Add to batch'} className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${batchQueueModifiers.includes(qm.id) ? 'bg-purple-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-green-400'}`}>+</button>
                    <button onClick={() => openQMModal(qm)} className="px-1.5 py-0.5 rounded text-[9px] bg-zinc-800 text-zinc-400 hover:text-purple-400">EDIT</button>
                    <button onClick={() => deleteQM(qm.id)} className="px-1.5 py-0.5 rounded text-[9px] bg-zinc-800 text-zinc-400 hover:text-red-400">DEL</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
          )}

          {/* Roleplay Result */}
          {roleplayResult && (
            <section className="space-y-4 border-t border-pink-500/20 pt-8">
              <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-widest border-l-2 border-pink-500 pl-3 flex justify-between items-center">
                <span className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-pink-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/>
                  </svg>
                  Roleplay Narrative
                </span>
            <button 
                  onClick={() => {navigator.clipboard.writeText(roleplayResult)}}
                  className="text-[10px] hover:text-white transition-colors"
            >
                  COPY
            </button>
              </h2>
              <div className="bg-gradient-to-br from-zinc-900 to-pink-950/20 border border-pink-500/20 rounded-xl min-h-[16rem] relative">
                <textarea 
                  value={roleplayResult}
                  onChange={(e) => setRoleplayResult(e.target.value)}
                  className="w-full h-full min-h-[16rem] bg-transparent text-sm text-zinc-300 leading-relaxed selection:bg-pink-500/20 p-6 resize-none outline-none focus:ring-1 focus:ring-pink-600/50 rounded-xl"
                  spellCheck={false}
                />
              </div>
          </section>
            )}
        </div>
      </main>

      {/* Error Toast */}
      {error && (
        <div className="fixed bottom-6 right-6 bg-red-950/90 border border-red-500/50 text-red-200 p-4 rounded-lg shadow-2xl max-w-md animate-in slide-in-from-right duration-300 z-50">
          <div className="flex items-start gap-3">
            <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            <div className="text-xs">
              <span className="font-bold block uppercase mb-1">System Error</span>
              {error}
            </div>
            <button onClick={() => setError(null)} className="opacity-50 hover:opacity-100">×</button>
          </div>
        </div>
      )}

      {/* Roleplay Character Card Modal */}
      {showRoleplayCardModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-pink-500/30 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl animate-in zoom-in-95 flex flex-col">
            {/* Header */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between flex-shrink-0">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <span className="text-pink-400">💋</span>
                Character Card Creator
              </h3>
              <button onClick={() => setShowRoleplayCardModal(false)} className="text-zinc-500 hover:text-white text-xl">×</button>
            </div>
            
            {/* Content - scrollable */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Traits Section */}
              <div className="space-y-3 p-4 bg-zinc-800/50 rounded-xl border border-pink-500/20">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-pink-400 font-semibold uppercase tracking-wider">Include Traits (select for bio)</label>
                  <div className="flex gap-2">
                    <button onClick={selectAllTraits} className="text-[10px] px-2 py-1 bg-pink-600/20 hover:bg-pink-600/40 text-pink-400 rounded transition-colors">
                      Select All
                    </button>
                    <button onClick={deselectAllTraits} className="text-[10px] px-2 py-1 bg-zinc-700 hover:bg-zinc-600 text-zinc-400 rounded transition-colors">
                      Deselect All
                    </button>
                  </div>
                </div>
                
                <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
                  {Object.entries(allTraits).map(([key, label]) => (
                    <label 
                      key={key} 
                      className={`flex items-center gap-1.5 p-1.5 rounded-lg cursor-pointer transition-all text-[10px] ${
                        rpTraits[key] 
                          ? 'bg-pink-600/30 text-pink-300 border border-pink-500/50' 
                          : 'bg-zinc-800 text-zinc-500 hover:bg-zinc-700 border border-transparent'
                      }`}
                    >
                      <input 
                        type="checkbox" 
                        checked={rpTraits[key]} 
                        onChange={e => setRpTraits({...rpTraits, [key]: e.target.checked})}
                        className="hidden"
                      />
                      <span className="truncate">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
              
              {/* Character Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Name */}
                <div className="space-y-2">
                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Character Name</label>
                  <input 
                    type="text"
                    placeholder="Leave empty for AI to generate..."
                    value={rpCharName}
                    onChange={e => setRpCharName(e.target.value)}
                    className="w-full bg-zinc-800 border border-white/5 rounded-lg p-3 text-sm focus:ring-1 focus:ring-pink-600 outline-none"
                  />
                </div>
                
                {/* Scenario */}
                <div className="space-y-2">
                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Scenario</label>
                  <input 
                    type="text"
                    placeholder="e.g., sitting on a beach, in a nightclub..."
                    value={rpScenario}
                    onChange={e => setRpScenario(e.target.value)}
                    className="w-full bg-zinc-800 border border-white/5 rounded-lg p-3 text-sm focus:ring-1 focus:ring-pink-600 outline-none"
                  />
                </div>
                
                {/* Bio */}
                <div className="space-y-2">
                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Character Bio</label>
                  <textarea 
                    rows={4}
                    placeholder="Leave empty for AI to generate based on image and traits..."
                    value={rpCharBio}
                    onChange={e => setRpCharBio(e.target.value)}
                    className="w-full bg-zinc-800 border border-white/5 rounded-lg p-3 text-sm focus:ring-1 focus:ring-pink-600 outline-none resize-none"
                  />
                </div>
                
                {/* Personality */}
                <div className="space-y-2">
                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Personality</label>
                  <textarea 
                    rows={4}
                    placeholder="Leave empty for AI to generate..."
                    value={rpPersonality}
                    onChange={e => setRpPersonality(e.target.value)}
                    className="w-full bg-zinc-800 border border-white/5 rounded-lg p-3 text-sm focus:ring-1 focus:ring-pink-600 outline-none resize-none"
                  />
                </div>
              </div>
              
              {/* First Message - Full Width */}
              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">First Message (Opening)</label>
                <textarea 
                  rows={5}
                  placeholder="AI will generate an engaging opening message..."
                  value={rpFirstMessage}
                  onChange={e => setRpFirstMessage(e.target.value)}
                  className="w-full bg-zinc-800 border border-white/5 rounded-lg p-3 text-sm focus:ring-1 focus:ring-pink-600 outline-none resize-none"
                />
              </div>
              
              {/* Image Preview */}
              {image && (
                <div className="flex justify-center">
                  <img src={image} alt="Character" className="max-h-40 rounded-lg border border-white/10" />
                </div>
              )}
            </div>
            
            {/* Footer - fixed */}
            <div className="p-4 border-t border-white/10 flex gap-3 flex-shrink-0">
              <button
                onClick={() => setShowRoleplayCardModal(false)}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors"
              >
                CANCEL
              </button>
              <button
                onClick={generateCharacterCard}
                disabled={rpGenerating}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {rpGenerating ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  '✨ GENERATE'
                )}
              </button>
              <button
                onClick={exportCharacterCard}
                disabled={!rpCharName && !rpCharBio && !rpFirstMessage}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 disabled:opacity-30 transition-colors flex items-center justify-center gap-2"
              >
                📥 EXPORT PNG
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template Variables Modal - shown when applying QM with variables */}
      {showTemplateModal && pendingQM && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-amber-500/30 rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl animate-in zoom-in-95 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <span className="text-amber-400">🔧</span>
                {pendingQM.label}
              </h3>
              <button onClick={closeTemplateModal} className="text-zinc-500 hover:text-white text-xl">×</button>
            </div>
            
            {templateLoading ? (
              <div className="py-12 text-center">
                <div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mx-auto mb-4" />
                <p className="text-sm text-zinc-500">Generating options...</p>
              </div>
            ) : (
              <>
                <p className="text-xs text-zinc-500">Select options for each variable, or type your own:</p>
                
                <div className="space-y-4">
                  {templateVars.map((v, idx) => (
                    <div key={v.name} className="space-y-2">
                      <label className="text-sm text-amber-400 font-semibold block">
                        {v.name.replace(/_/g, ' ')}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {v.options.map((opt, optIdx) => (
                          <button
                            key={optIdx}
                            onClick={() => {
                              const newVars = [...templateVars];
                              newVars[idx].selected = opt;
                              setTemplateVars(newVars);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs transition-all ${
                              v.selected === opt
                                ? 'bg-amber-600 text-white'
                                : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        placeholder="Or type custom value..."
                        value={v.options.includes(v.selected) ? '' : v.selected}
                        onChange={(e) => {
                          const newVars = [...templateVars];
                          newVars[idx].selected = e.target.value;
                          setTemplateVars(newVars);
                        }}
                        className="w-full bg-zinc-800 border border-white/5 rounded-lg p-2.5 text-sm focus:ring-1 focus:ring-amber-600 outline-none"
                      />
                    </div>
                  ))}
                </div>
                
                {/* Live Preview */}
                <div className="space-y-2 pt-4 border-t border-amber-500/20">
                  <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Preview</label>
                  <div className="text-xs text-zinc-400 bg-zinc-800/50 rounded-lg p-3 font-mono leading-relaxed">
                    {(() => {
                      let preview = pendingQM.instruction;
                      templateVars.forEach(v => {
                        const replacement = v.selected 
                          ? `<span class="text-amber-400 font-semibold">${v.selected}</span>` 
                          : `<span class="text-zinc-600">{${v.name}}</span>`;
                        preview = preview.replace(new RegExp(`\\{${v.name}\\}`, 'g'), replacement);
                      });
                      return <span dangerouslySetInnerHTML={{ __html: preview }} />;
                    })()}
                  </div>
                </div>
                
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={closeTemplateModal}
                    className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors"
                  >
                    CANCEL
                  </button>
                  <button
                    onClick={applyFilledTemplate}
                    disabled={templateVars.some(v => !v.selected)}
                    className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 disabled:opacity-30 transition-colors"
                  >
                    APPLY MODIFIER
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* QM Modal */}
      {showQMModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties} onPaste={useAIForQM ? handleQmImagePaste : undefined}>
          <div className="bg-zinc-900 border border-white/10 rounded-2xl w-full max-w-xl p-6 space-y-5 shadow-2xl animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold tracking-tight">
              {editingQMId ? 'Edit Modifier' : 'New Quick Modifier'}
            </h3>
            
            <div className="space-y-4">
              {/* Label input */}
              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Modifier Name</label>
                <input 
                  placeholder="e.g., Fatima's Butt, Studio Lighting, Beach Pose" 
                  value={newQMLabel} 
                  onChange={e => setNewQMLabel(e.target.value)}
                  className="w-full bg-zinc-800 border border-white/5 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none"
                />
              </div>
              
              {/* AI Toggle - only show when creating new */}
              {!editingQMId && (
                <div 
                  className={`p-3 border rounded-lg cursor-pointer transition-all ${
                    useAIForQM 
                      ? 'bg-gradient-to-r from-purple-900/30 to-pink-900/30 border-purple-500/30' 
                      : 'bg-zinc-800/50 border-white/5 hover:border-white/10'
                  }`}
                  onClick={() => setUseAIForQM(!useAIForQM)}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${useAIForQM ? 'bg-purple-600 border-purple-600' : 'border-zinc-600'}`}>
                      {useAIForQM && <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/></svg>}
                    </div>
                    <div className="flex-1">
                      <span className="font-semibold text-sm text-purple-400">Use AI Assistant</span>
                      <span className="block text-zinc-500 text-[10px] mt-0.5">AI helps create detailed modifier instructions</span>
                    </div>
                  </div>
                </div>
              )}
              
              {/* AI Mode Selector Tabs */}
              {useAIForQM && !editingQMId && aiQMStep === 'label' && (
                <div className="flex gap-1 p-1 bg-zinc-800 rounded-lg">
                  <button
                    onClick={() => setAiQMMode('image')}
                    className={`flex-1 py-2 px-3 rounded-md text-xs font-medium transition-all ${
                      aiQMMode === 'image' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    📷 Reference Image
                  </button>
                  <button
                    onClick={() => setAiQMMode('gallery')}
                    className={`flex-1 py-2 px-3 rounded-md text-xs font-medium transition-all ${
                      aiQMMode === 'gallery' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    🖼️ Gallery Style
                  </button>
                  <button
                    onClick={() => setAiQMMode('questions')}
                    className={`flex-1 py-2 px-3 rounded-md text-xs font-medium transition-all ${
                      aiQMMode === 'questions' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    💬 Questions Only
                  </button>
                </div>
              )}
              
              {/* AI Mode: Reference Image */}
              {useAIForQM && !editingQMId && aiQMStep === 'label' && aiQMMode === 'image' && (
                <div className="space-y-4 p-4 bg-zinc-800/50 rounded-xl border border-purple-500/20">
                  {/* Reference Image Area - Optional */}
                  <div className="space-y-2">
                    <label className="text-[10px] text-purple-400 uppercase tracking-wider block flex items-center gap-2">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                      </svg>
                      Reference Image (optional)
                    </label>
                    <div 
                      className={`relative border-2 border-dashed rounded-xl transition-all h-32 flex items-center justify-center ${
                        qmReferenceImage ? 'border-purple-500/50 bg-purple-900/10' : 'border-zinc-700 hover:border-zinc-600'
                      }`}
                    >
                      {qmReferenceImage ? (
                        <>
                          <img src={qmReferenceImage} alt="Reference" className="h-full object-contain rounded-lg" />
                          <button 
                            onClick={() => setQmReferenceImage(null)} 
                            className="absolute top-2 right-2 bg-black/80 hover:bg-red-900 p-1.5 rounded-full"
                          >
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
                          </button>
                        </>
                      ) : (
                        <div className="text-center">
                          <p className="text-zinc-500 text-xs">Paste (Cmd+V) or click to upload</p>
                          <p className="text-zinc-600 text-[10px] mt-1">AI will analyze & ask questions about the image</p>
                        </div>
                      )}
                    </div>
                    <input ref={qmFileInputRef} type="file" onChange={handleQmFileUpload} className="hidden" accept="image/*" />
                    <button
                      onClick={() => qmFileInputRef.current?.click()}
                      className="w-full py-1.5 rounded-lg text-[10px] bg-zinc-700 hover:bg-zinc-600 transition-colors"
                    >
                      UPLOAD REFERENCE IMAGE
                    </button>
                  </div>
                  
                  {/* What to copy / Instructions */}
                  <div className="space-y-2">
                    <label className="text-[10px] text-purple-400 uppercase tracking-wider block">
                      {qmReferenceImage ? 'What to copy from the image?' : 'What do you want to create?'}
                    </label>
                    <input 
                      type="text"
                      placeholder={qmReferenceImage 
                        ? "e.g., copy the shape and form of the butt, the lighting setup, the pose..." 
                        : "e.g., larger breasts, slimmer waist, dramatic lighting..."}
                      value={qmCopyWhat}
                      onChange={e => setQmCopyWhat(e.target.value)}
                      className="w-full bg-zinc-900 border border-white/5 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none"
                    />
                  </div>
                  
                  {/* Info text */}
                  <p className="text-[10px] text-zinc-500">
                    {qmReferenceImage 
                      ? "✨ AI will analyze the image and ask specific questions about what you see"
                      : "💡 Add a reference image for AI to analyze, or just describe what you want"}
                  </p>
                </div>
              )}
              
              {/* AI Mode: Gallery Style Scanner */}
              {useAIForQM && !editingQMId && aiQMStep === 'label' && aiQMMode === 'gallery' && (
                <div className="space-y-4 p-4 bg-zinc-800/50 rounded-xl border border-purple-500/20 max-h-[70vh] overflow-y-auto">
                  {/* Gallery URLs - visit and extract images */}
                  <div className="space-y-2">
                    <label className="text-[10px] text-purple-400 uppercase tracking-wider block">Gallery page URLs (one per line)</label>
                    <textarea
                      value={galleryUrls}
                      onChange={e => setGalleryUrls(e.target.value)}
                      placeholder="Paste gallery URLs, one per line (erosberry, sensualgirls, tumblr, pinterest...)"
                      className="w-full bg-zinc-900 border border-white/5 rounded-lg p-2.5 text-xs focus:ring-1 focus:ring-purple-600 outline-none resize-none h-16 font-mono"
                    />
                    <div className="flex items-center gap-2 flex-wrap">
                      {window.electronAPI?.openTumblrLogin && (
                        <>
                          <button
                            type="button"
                            onClick={() => window.electronAPI.openTumblrLogin?.()}
                            className="px-3 py-1.5 text-xs font-medium bg-purple-600/30 hover:bg-purple-600/50 text-purple-300 border border-purple-500/50 rounded-lg flex items-center gap-1.5"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"/>
                            </svg>
                            Login to Tumblr (for mature blogs)
                          </button>
                          {window.electronAPI?.closeTumblrLoginWindow && (
                            <button
                              type="button"
                              onClick={() => window.electronAPI.closeTumblrLoginWindow?.()}
                              className="px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 border border-white/10 hover:border-white/20 rounded-lg"
                            >
                              Close Tumblr window
                            </button>
                          )}
                        </>
                      )}
                      <label className="text-[10px] text-zinc-500 flex items-center gap-1">
                        Max images:
                        <input
                          type="number"
                          min={10}
                          max={500}
                          value={galleryMaxImages}
                          onChange={e => {
                            const n = parseInt(e.target.value, 10);
                            if (!isNaN(n) && n >= 10 && n <= 500) setGalleryMaxImages(n);
                          }}
                          onBlur={e => {
                            const n = parseInt((e.target as HTMLInputElement).value, 10);
                            if (isNaN(n) || n < 10) setGalleryMaxImages(80);
                            else if (n > 500) setGalleryMaxImages(500);
                          }}
                          className="w-14 px-2 py-0.5 bg-zinc-900 border border-white/5 rounded text-xs"
                        />
                      </label>
                    </div>
                    <button
                      onClick={scanGalleryUrls}
                      disabled={galleryScanLoading || !galleryUrls.trim()}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 rounded-lg text-xs font-semibold flex items-center gap-2"
                    >
                      {galleryScanLoading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Scanning...
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"/>
                          </svg>
                          Visit URLs & Extract Images
                        </>
                      )}
                    </button>
                  </div>
                  
                  {/* Image gallery with checkboxes */}
                  {galleryImages.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] text-purple-400 uppercase tracking-wider block">
                          {gallerySelectedImages.size} of {galleryImages.length} selected (analyzing up to 8)
                        </label>
                        <div className="flex gap-1">
                          <button onClick={selectAllGalleryImages} className="text-[9px] text-purple-400 hover:text-purple-300">All</button>
                          <span className="text-zinc-600">|</span>
                          <button onClick={deselectAllGalleryImages} className="text-[9px] text-purple-400 hover:text-purple-300">None</button>
                          <span className="text-zinc-600">|</span>
                          <button onClick={emptyGalleryImages} className="text-[9px] text-red-400 hover:text-red-300">Empty</button>
                        </div>
                      </div>
                      <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-48 overflow-y-auto p-1">
                        {galleryImages.map((url) => (
                          <div key={url} className="relative group min-w-0">
                            <label className={`block cursor-pointer rounded border-2 transition-all ${
                              gallerySelectedImages.has(url) ? 'border-purple-500 ring-1 ring-purple-500/50' : 'border-white/10 hover:border-white/30'
                            }`}>
                              <input
                                type="checkbox"
                                checked={gallerySelectedImages.has(url)}
                                onChange={() => toggleGalleryImageSelection(url)}
                                className="sr-only"
                              />
                              <GalleryImageThumbnail 
                                url={url} 
                                alt=""
                                className="w-full aspect-square object-cover rounded min-h-[3rem]"
                              />
                              <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded flex items-center justify-center ${
                                gallerySelectedImages.has(url) ? 'bg-purple-600' : 'bg-zinc-800/80'
                              }`}>
                                {gallerySelectedImages.has(url) && (
                                  <svg className="w-2.5 h-2.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/>
                                  </svg>
                                )}
                              </div>
                            </label>
                            <button
                              onClick={(e) => { e.preventDefault(); removeGalleryImage(url); }}
                              className="absolute top-0.5 right-0.5 bg-red-600 rounded w-4 h-4 text-[10px] opacity-0 group-hover:opacity-100 flex items-center justify-center"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {/* Paste Images Directly */}
                  <div 
                    className="border-2 border-dashed border-zinc-700 hover:border-purple-500/50 rounded-xl p-4 text-center cursor-pointer transition-colors"
                    onPaste={(e) => {
                      // Handle pasted images
                      const items = e.clipboardData.items;
                      for (let i = 0; i < items.length; i++) {
                        if (items[i].type.indexOf("image") !== -1) {
                          const blob = items[i].getAsFile();
                          if (blob) {
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              const dataUrl = event.target?.result as string;
                              if (dataUrl && !galleryImages.includes(dataUrl)) {
                                setGalleryImages(prev => [...prev, dataUrl]);
                                setGallerySelectedImages(prev => new Set([...prev, dataUrl]));
                              }
                            };
                            reader.readAsDataURL(blob);
                          }
                        }
                      }
                      // Handle pasted URLs
                      const text = e.clipboardData.getData('text');
                      if (text) {
                        const urls = text.split(/[\n,\s]/).map(u => u.trim()).filter(u => u && isValidImageUrl(u));
                        urls.forEach(url => addManualGalleryImage(url));
                      }
                    }}
                    tabIndex={0}
                  >
                    <div className="text-purple-400 text-sm font-medium mb-1">📋 Click here and paste images (Cmd+V)</div>
                    <div className="text-zinc-500 text-xs">Copy images directly from browser, or paste image URLs</div>
                  </div>
                  
                  {/* URL Input as backup */}
                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Or paste image URLs</label>
                    <input 
                      type="text"
                      placeholder="Paste URL and press Enter..."
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const url = (e.target as HTMLInputElement).value.trim();
                          if (url && isValidImageUrl(url)) {
                            addManualGalleryImage(url);
                          }
                          (e.target as HTMLInputElement).value = '';
                        }
                      }}
                      className="w-full bg-zinc-900 border border-white/5 rounded-lg p-2 text-xs focus:ring-1 focus:ring-purple-600 outline-none"
                    />
                  </div>
                  
                  {/* What to Copy Checkboxes */}
                  {galleryImages.length > 0 && (
                    <div className="space-y-3 pt-2 border-t border-white/5">
                      <label className="text-[10px] text-purple-400 uppercase tracking-wider block">What to copy from this gallery?</label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { key: 'lighting', label: '💡 Lighting Style' },
                          { key: 'poses', label: '🧘 Poses' },
                          { key: 'bodyTypes', label: '👤 Body Types' },
                          { key: 'colorGrading', label: '🎨 Color Grading' },
                          { key: 'environment', label: '🏠 Environment' },
                          { key: 'cameraAngles', label: '📐 Camera Angles' },
                          { key: 'composition', label: '🖼️ Composition' },
                          { key: 'mood', label: '✨ Mood/Atmosphere' },
                          { key: 'skinTexture', label: '🫧 Skin Texture' },
                          { key: 'clothing', label: '👗 Clothing Style' },
                        ].map(({ key, label }) => (
                          <label key={key} className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900/50 hover:bg-zinc-900 cursor-pointer transition-colors">
                            <input 
                              type="checkbox" 
                              checked={galleryCheckboxes[key as keyof typeof galleryCheckboxes]}
                              onChange={e => setGalleryCheckboxes({...galleryCheckboxes, [key]: e.target.checked})}
                              className="w-4 h-4 rounded border-white/10 bg-zinc-800 text-purple-600 focus:ring-0"
                            />
                            <span className="text-xs text-zinc-300">{label}</span>
                          </label>
                        ))}
                      </div>
                      
                      {/* Custom aspects */}
                      <div className="space-y-2">
                        <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Custom aspects (comma separated)</label>
                        <input 
                          type="text"
                          placeholder="e.g., hair style, jewelry, tattoos, specific body part details..."
                          value={galleryCustomCopy}
                          onChange={e => setGalleryCustomCopy(e.target.value)}
                          className="w-full bg-zinc-900 border border-white/5 rounded-lg p-2.5 text-sm focus:ring-1 focus:ring-purple-600 outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
              
              {/* AI Mode: Questions Only */}
              {useAIForQM && !editingQMId && aiQMStep === 'label' && aiQMMode === 'questions' && (
                <div className="p-4 bg-zinc-800/50 rounded-xl border border-purple-500/20">
                  <p className="text-xs text-zinc-400">
                    Enter a modifier name above (e.g., "Larger Breasts", "Studio Lighting") and click the button below. AI will ask you specific questions to create a detailed instruction.
                  </p>
                </div>
              )}
              
              {/* AI Mode: Questions - Step 2 */}
              {useAIForQM && !editingQMId && aiQMStep === 'questions' && (
                <div className="space-y-4 p-4 bg-zinc-800/50 rounded-xl border border-purple-500/20">
                  <div className="flex items-center gap-2 text-sm text-purple-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
                    </svg>
                    <span>Answer these questions for: <strong>{newQMLabel}</strong></span>
                  </div>
                  
                  <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-2">
                    {aiQMQuestions.map((question, idx) => (
                      <div key={idx} className="space-y-1">
                        <label className="text-xs text-zinc-400 block">{idx + 1}. {question}</label>
                        <input 
                          type="text"
                          placeholder="Your answer..."
                          value={aiQMAnswers[idx] || ''}
                          onChange={e => {
                            const newAnswers = [...aiQMAnswers];
                            newAnswers[idx] = e.target.value;
                            setAiQMAnswers(newAnswers);
                          }}
                          className="w-full bg-zinc-900 border border-white/5 rounded-lg p-2.5 text-sm focus:ring-1 focus:ring-purple-600 outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              {/* Manual instruction input - show when AI is off or editing */}
              {(!useAIForQM || editingQMId) && (
              <div className="space-y-3">
              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Model Instruction</label>
                <textarea 
                      rows={4} 
                      placeholder={"Write your instruction, or use {VARIABLES} for dynamic options:\n\nExtremely {SIZE} bubble butt, {SHAPE} cheeks, {FIRMNESS} and {JIGGLY_STATE}"} 
                      value={newQMInstruction} 
                      onChange={e => setNewQMInstruction(e.target.value)}
                    className="w-full bg-zinc-800 border border-white/5 rounded-lg p-3 text-sm focus:ring-1 focus:ring-purple-600 outline-none resize-none font-mono"
                />
              </div>
                
                {/* Template info - show if variables detected */}
                {detectTemplateVars(newQMInstruction).length > 0 && (
                  <div className="p-3 bg-gradient-to-r from-amber-900/20 to-orange-900/20 border border-amber-500/30 rounded-lg">
                    <div className="flex items-center gap-2 text-xs text-amber-400">
                      <span>🔧</span>
                      <span className="font-medium">{detectTemplateVars(newQMInstruction).length} variable(s) detected</span>
            </div>
                    <p className="text-[10px] text-amber-400/60 mt-1">
                      Variables: {detectTemplateVars(newQMInstruction).map(v => `{${v}}`).join(', ')}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-2">
                      💡 When you apply this modifier, AI will ask you to fill in each variable with options!
                    </p>
                  </div>
                )}
                {newQMLibrary.length > 0 && (
                  <div className="p-3 bg-gradient-to-r from-purple-900/20 to-pink-900/20 border border-purple-500/30 rounded-lg">
                    <div className="flex items-center gap-2 text-xs text-purple-400">
                      <span>🎲</span>
                      <span className="font-medium">{newQMLibrary.length} variations</span>
                    </div>
                    <p className="text-[10px] text-purple-400/80 mt-1">
                      When applied, a random variation is picked — so you get different poses/styles each time while staying true to the gallery.
                    </p>
                    <div className="mt-2 flex items-center gap-1">
                      <span className="text-[10px] text-zinc-500">Randomize from:</span>
                      {([25, 50, 75, 100] as const).map(pct => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setNewQMLibraryRange(pct)}
                          className={`px-2 py-1 rounded text-[10px] font-medium transition-colors ${
                            newQMLibraryRange === pct
                              ? 'bg-purple-600 text-white'
                              : 'bg-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                          title={`Use first ${pct}% of library (${Math.max(1, Math.ceil(newQMLibrary.length * pct / 100))} variations)`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              )}
              
              {/* Buttons */}
              <div className="flex gap-3 pt-2">
                {aiQMStep === 'questions' ? (
                  <>
                    <button 
                      onClick={() => setAiQMStep('label')} 
                      className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors"
                    >
                      BACK
                    </button>
                    <button 
                      onClick={generateAIInstruction}
                      disabled={aiQMLoading}
                      className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-30 transition-colors flex items-center justify-center gap-2"
                    >
                      {aiQMLoading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'GENERATE INSTRUCTION'}
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={closeQMModal} className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors">
                      CANCEL
                    </button>
                    {useAIForQM && !editingQMId && aiQMMode === 'gallery' ? (
                      <button 
                        onClick={analyzeGalleryStyle}
                        disabled={galleryImages.length === 0 || (gallerySelectedImages.size === 0 && galleryImages.length > 0) || (!Object.values(galleryCheckboxes).some(v => v) && !galleryCustomCopy) || aiQMLoading}
                        className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-30 transition-colors flex items-center justify-center gap-2"
                      >
                        {aiQMLoading ? (
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          '🎨 ANALYZE GALLERY STYLE'
                        )}
                      </button>
                    ) : useAIForQM && !editingQMId ? (
                      <button 
                        onClick={generateAIQuestions}
                        disabled={(!newQMLabel && !qmCopyWhat && !qmReferenceImage) || !apiKey || aiQMLoading}
                        className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-30 transition-colors flex items-center justify-center gap-2"
                      >
                        {aiQMLoading ? (
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            {qmReferenceImage && <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>}
                            {qmReferenceImage ? 'ANALYZE IMAGE & ASK QUESTIONS' : 'GET AI QUESTIONS'}
                          </>
                        )}
                      </button>
                    ) : (
                      <button 
                        onClick={saveQM}
                        disabled={!newQMLabel || !newQMInstruction}
                        className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 disabled:opacity-30 transition-colors"
                      >
                        SAVE MODIFIER
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* API Key Modal */}
      {showApiKeyModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-white/10 rounded-2xl w-full max-w-md p-6 space-y-6 shadow-2xl animate-in zoom-in-95">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-orange-600 to-amber-600 flex items-center justify-center">
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"/>
                </svg>
              </div>
              <h3 className="text-lg font-bold tracking-tight">API Keys</h3>
              <p className="text-zinc-500 text-xs mt-2">
                Configure your AI provider API keys
              </p>
            </div>
            
            {/* Grok API Key */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-orange-400 flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${apiKey ? 'bg-green-500' : 'bg-zinc-600'}`} />
                  Grok (xAI)
                </label>
                <a href="https://console.x.ai" target="_blank" rel="noopener" className="text-[10px] text-zinc-500 hover:text-purple-400" title="Sign in with your grok.com/xAI account">
                  Get key →
                </a>
              </div>
              <input 
                type="password"
                placeholder="xai-xxxxxxxxxxxxxxxxxxxxxxxxxx" 
                value={apiKey} 
                onChange={e => setApiKey(e.target.value)}
                className="w-full bg-zinc-800 border border-orange-500/20 rounded-lg p-3 text-sm focus:ring-1 focus:ring-orange-600 outline-none font-mono"
              />
              <div className="flex flex-col gap-3 mt-2 p-2 bg-zinc-800/50 rounded-lg border border-orange-500/10">
                <div className="flex items-center gap-2">
                  <label className="text-[10px] text-zinc-500 w-24 shrink-0">Chat (prompts):</label>
                  <select 
                    value={grokModel} 
                    onChange={e => saveGrokModel(e.target.value)}
                    disabled={modelsLoading}
                    className="flex-1 bg-zinc-800 border border-orange-500/20 rounded-lg px-2 py-1.5 text-xs focus:ring-1 focus:ring-orange-600 outline-none"
                  >
                    {(() => {
                      const base = availableGrokModels.length ? availableGrokModels : [
                        { id: 'grok-2-vision-latest', label: 'grok-2-vision-latest' },
                        { id: 'grok-4-1-fast-reasoning', label: 'grok-4-1-fast-reasoning' },
                      ];
                      const list = base.some(m => m.id === grokModel) ? base : [{ id: grokModel, label: grokModel }, ...base];
                      return list.map(m => <option key={m.id} value={m.id}>{m.label || m.id}</option>);
                    })()}
                  </select>
                  {modelsLoading && <span className="text-[9px] text-zinc-500">loading…</span>}
                  <button
                    type="button"
                    onClick={() => fetchGrokModels()}
                    disabled={modelsLoading || !apiKey}
                    className="p-1 rounded hover:bg-zinc-700 text-zinc-500 hover:text-orange-400"
                    title="Refresh model list"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[10px] text-amber-400 w-24 shrink-0 font-medium">Image gen:</label>
                  <select 
                    value={grokImageModel} 
                    onChange={e => saveGrokImageModel(e.target.value)}
                    disabled={modelsLoading}
                    className="flex-1 bg-zinc-800 border border-amber-500/30 rounded-lg px-2 py-1.5 text-xs focus:ring-1 focus:ring-amber-600 outline-none"
                  >
                    {(() => {
                      const base = availableGrokImageModels.length ? availableGrokImageModels : [
                        { id: 'grok-imagine-image', label: 'grok-imagine-image' },
                        { id: 'grok-imagine-image-pro', label: 'grok-imagine-image-pro' },
                      ];
                      const list = base.some(m => m.id === grokImageModel) ? base : [{ id: grokImageModel, label: grokImageModel }, ...base];
                      return list.map(m => <option key={m.id} value={m.id}>{m.label || m.id}</option>);
                    })()}
                  </select>
                  {modelsLoading && <span className="text-[9px] text-zinc-500">loading…</span>}
                </div>
              </div>
            </div>
            
            {/* Claude API Key */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-amber-400 flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${claudeApiKey ? 'bg-green-500' : 'bg-zinc-600'}`} />
                  Claude (Anthropic)
                </label>
                <a href="https://console.anthropic.com" target="_blank" rel="noopener" className="text-[10px] text-zinc-500 hover:text-purple-400">
                  Get key →
                </a>
              </div>
              <input 
                type="password"
                placeholder="sk-ant-xxxxxxxxxxxxxxxxxxxxxxxxxx" 
                value={claudeApiKey} 
                onChange={e => setClaudeApiKey(e.target.value)}
                className="w-full bg-zinc-800 border border-amber-500/20 rounded-lg p-3 text-sm focus:ring-1 focus:ring-amber-600 outline-none font-mono"
              />
            </div>
            
            <div className="flex gap-3">
              {(apiKey || claudeApiKey) && (
                <button onClick={() => setShowApiKeyModal(false)} className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors">CANCEL</button>
              )}
              <button 
                onClick={() => {
                  saveGrokApiKey(apiKey);
                  saveClaudeApiKey(claudeApiKey);
                  setShowApiKeyModal(false);
                }} 
                disabled={!apiKey && !claudeApiKey}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 disabled:opacity-30 transition-colors"
              >
                SAVE KEYS
              </button>
            </div>
            <p className="text-[10px] text-zinc-600 text-center">
              Your API keys are stored locally on your device only.
            </p>
          </div>
        </div>
      )}

      {/* System Prompt Modal */}
      {showSystemPromptModal && (
        <div 
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <div className="bg-zinc-900 border border-white/10 rounded-2xl w-full max-w-3xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight">System Prompt</h3>
              <button 
                onClick={() => {
                  setTempSystemPrompt(DEFAULT_SYSTEM_PROMPT);
                  setSelectedPresetId('default');
                }}
                className="text-[10px] text-purple-400 hover:text-purple-300 transition-colors"
              >
                RESET TO DEFAULT
              </button>
            </div>
            
            {/* Saved Presets Selector */}
            <div className="p-3 bg-zinc-800/50 border border-white/5 rounded-xl space-y-3">
              <div className="flex items-center gap-3">
                <label className="text-[10px] text-zinc-500 uppercase tracking-wider whitespace-nowrap">Load Preset:</label>
                <select 
                  value={selectedPresetId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedPresetId(id);
                    if (id === 'default') {
                      setTempSystemPrompt(DEFAULT_SYSTEM_PROMPT);
                    } else {
                      const preset = savedPrompts.find(p => p.id === id);
                      if (preset) setTempSystemPrompt(preset.prompt);
                    }
                  }}
                  className="flex-1 bg-zinc-900 border border-white/10 rounded-lg p-2 text-sm focus:ring-1 focus:ring-purple-600 outline-none"
                >
                  <option value="default">Default Prompt</option>
                  {savedPrompts.map(preset => (
                    <option key={preset.id} value={preset.id}>{preset.name}</option>
                  ))}
                </select>
                
                {/* Delete preset button */}
                {selectedPresetId !== 'default' && (
                  <button
                    onClick={() => {
                      if (confirm('Delete this preset?')) {
                        setSavedPrompts(prev => prev.filter(p => p.id !== selectedPresetId));
                        setSelectedPresetId('default');
                        setTempSystemPrompt(DEFAULT_SYSTEM_PROMPT);
                      }
                    }}
                    className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/30 rounded-lg transition-colors"
                    title="Delete preset"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                    </svg>
                  </button>
                )}
              </div>
              
              {/* Save as new preset */}
              {showSavePromptInput ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="Enter preset name..."
                    className="flex-1 bg-zinc-900 border border-purple-500/30 rounded-lg p-2 text-sm focus:ring-1 focus:ring-purple-600 outline-none"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newPresetName.trim()) {
                        const newId = `preset_${Date.now()}`;
                        setSavedPrompts(prev => [...prev, { id: newId, name: newPresetName.trim(), prompt: tempSystemPrompt }]);
                        setSelectedPresetId(newId);
                        setNewPresetName('');
                        setShowSavePromptInput(false);
                      } else if (e.key === 'Escape') {
                        setShowSavePromptInput(false);
                        setNewPresetName('');
                      }
                    }}
                  />
                  <button
                    onClick={() => {
                      if (newPresetName.trim()) {
                        const newId = `preset_${Date.now()}`;
                        setSavedPrompts(prev => [...prev, { id: newId, name: newPresetName.trim(), prompt: tempSystemPrompt }]);
                        setSelectedPresetId(newId);
                        setNewPresetName('');
                        setShowSavePromptInput(false);
                      }
                    }}
                    className="px-3 py-2 bg-purple-600 hover:bg-purple-500 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setShowSavePromptInput(false);
                      setNewPresetName('');
                    }}
                    className="px-3 py-2 bg-zinc-700 hover:bg-zinc-600 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setShowSavePromptInput(true)}
                  className="w-full py-2 border border-dashed border-purple-500/30 rounded-lg text-xs text-purple-400 hover:text-purple-300 hover:border-purple-500/50 hover:bg-purple-900/10 transition-all flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                  </svg>
                  Save Current as New Preset
                </button>
              )}
            </div>
            
            <p className="text-zinc-500 text-xs">
              Customize the prompt sent to Grok. Use these variables: <code className="bg-zinc-800 px-1 rounded">{"{{STYLE}}"}</code>, <code className="bg-zinc-800 px-1 rounded">{"{{PHOTOGRAPHER}}"}</code>, <code className="bg-zinc-800 px-1 rounded">{"{{TECH_VOCAB}}"}</code>, <code className="bg-zinc-800 px-1 rounded">{"{{BUDGET}}"}</code>
            </p>
            <div className="flex-1 min-h-0">
              <textarea 
                value={tempSystemPrompt}
                onChange={(e) => setTempSystemPrompt(e.target.value)}
                className="w-full h-full min-h-[400px] bg-zinc-800 border border-white/5 rounded-lg p-4 text-sm font-mono focus:ring-1 focus:ring-purple-600 outline-none resize-none"
                spellCheck={false}
              />
            </div>
            <div className="flex gap-3">
              <button 
                onClick={() => {
                  setShowSystemPromptModal(false);
                  setShowSavePromptInput(false);
                  setNewPresetName('');
                }} 
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors"
              >
                CANCEL
              </button>
              {/* USE THIS PROMPT: applies to app only — never overwrites presets */}
              <button 
                onClick={() => {
                  setSystemPrompt(tempSystemPrompt);
                  localStorage.setItem('av_system_prompt', tempSystemPrompt);
                  localStorage.setItem('av_active_preset_id', selectedPresetId);
                  setShowSystemPromptModal(false);
                  setShowSavePromptInput(false);
                  setNewPresetName('');
                }}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 transition-colors"
              >
                USE THIS PROMPT
              </button>
              {/* Update preset: only when a preset is selected — explicit overwrite */}
              {selectedPresetId !== 'default' && (
                <button 
                  onClick={() => {
                    setSavedPrompts(prev => prev.map(p => 
                      p.id === selectedPresetId ? { ...p, prompt: tempSystemPrompt } : p
                    ));
                    setSystemPrompt(tempSystemPrompt);
                    localStorage.setItem('av_system_prompt', tempSystemPrompt);
                    setShowSystemPromptModal(false);
                    setShowSavePromptInput(false);
                    setNewPresetName('');
                  }}
                  className="px-4 py-3 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 transition-colors"
                  title="Overwrite the selected preset with current content"
                >
                  Update preset
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Roleplay Prompt Modal */}
      {showRoleplayPromptModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-pink-500/20 rounded-2xl w-full max-w-3xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <svg className="w-5 h-5 text-pink-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/>
                </svg>
                Roleplay Prompt
              </h3>
              <button 
                onClick={() => {
                  setTempRoleplayPrompt(DEFAULT_ROLEPLAY_PROMPT);
                }}
                className="text-[10px] text-pink-400 hover:text-pink-300 transition-colors"
              >
                RESET TO DEFAULT
              </button>
            </div>
            <p className="text-zinc-500 text-xs">
              Customize the prompt used to generate roleplay narratives from images. This prompt instructs Grok on how to create the story.
            </p>
            <div className="flex-1 min-h-0">
              <textarea 
                value={tempRoleplayPrompt}
                onChange={(e) => setTempRoleplayPrompt(e.target.value)}
                className="w-full h-full min-h-[400px] bg-zinc-800 border border-pink-500/10 rounded-lg p-4 text-sm font-mono focus:ring-1 focus:ring-pink-600 outline-none resize-none"
                spellCheck={false}
              />
            </div>
            <div className="flex gap-3">
              <button 
                onClick={() => setShowRoleplayPromptModal(false)} 
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors"
              >
                CANCEL
              </button>
              <button 
                onClick={() => {
                  setRoleplayPrompt(tempRoleplayPrompt);
                  localStorage.setItem('av_roleplay_prompt', tempRoleplayPrompt);
                  setShowRoleplayPromptModal(false);
                }}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-pink-600 hover:bg-pink-500 transition-colors"
              >
                SAVE PROMPT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Variations Modal (Feature 10) */}
      {showVariationsModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-blue-500/20 rounded-2xl w-full max-w-3xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                ✨ Prompt Variations
              </h3>
              <button onClick={() => setShowVariationsModal(false)} className="text-zinc-400 hover:text-white">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-2">
              {variationsLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-8 h-8 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                </div>
              ) : variations.length > 0 ? (
                variations.map((v, i) => (
                  <div key={i} className="p-4 bg-zinc-800/50 border border-white/5 rounded-xl">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-[10px] text-blue-400">Variation {i + 1}</span>
                      <button
                        onClick={() => { setResult(v); setShowVariationsModal(false); }}
                        className="text-[10px] text-purple-400 hover:text-purple-300"
                      >
                        USE THIS
                      </button>
                    </div>
                    <p className="text-xs text-zinc-300 font-mono">{v}</p>
                  </div>
                ))
              ) : (
                <p className="text-center text-zinc-500 py-8">No variations generated yet</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Merge Modal (Feature 12) */}
      {showMergeModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-purple-500/20 rounded-2xl w-full max-w-3xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                🔀 Merge Prompts
              </h3>
              <button onClick={() => { setShowMergeModal(false); setCustomMergePrompt(''); }} className="text-zinc-400 hover:text-white">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            <p className="text-zinc-500 text-xs">Select prompts to merge together. The AI will combine the best elements.</p>
            
            {/* Add custom prompt field */}
            <div className="space-y-2 p-3 bg-zinc-800/50 rounded-lg border border-cyan-500/20">
              <label className="text-[10px] text-cyan-400 uppercase tracking-wider font-semibold">+ Add Custom Prompt to Merge</label>
              <div className="flex gap-2">
                <textarea
                  value={customMergePrompt}
                  onChange={(e) => setCustomMergePrompt(e.target.value)}
                  placeholder="Paste or type a prompt to merge with..."
                  className="flex-1 bg-zinc-900 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono resize-none h-20 focus:ring-1 focus:ring-cyan-600 outline-none"
                />
                <button
                  onClick={() => {
                    if (customMergePrompt.trim() && !selectedPromptsForMerge.includes(customMergePrompt.trim())) {
                      setSelectedPromptsForMerge(prev => [...prev, customMergePrompt.trim()]);
                      setCustomMergePrompt('');
                    }
                  }}
                  disabled={!customMergePrompt.trim()}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-30 transition-colors self-end"
                >
                  Add
                </button>
              </div>
            </div>
            
            {/* Current prompt */}
            {result && (
              <div 
                onClick={() => {
                  if (selectedPromptsForMerge.includes(result)) {
                    setSelectedPromptsForMerge(prev => prev.filter(p => p !== result));
                  } else {
                    setSelectedPromptsForMerge(prev => [...prev, result]);
                  }
                }}
                className={`p-3 rounded-lg border cursor-pointer transition-all ${
                  selectedPromptsForMerge.includes(result) 
                    ? 'border-purple-500 bg-purple-900/20' 
                    : 'border-white/10 hover:border-purple-500/50'
                }`}
              >
                <span className="text-[10px] text-purple-400">Current Prompt</span>
                <p className="text-xs text-zinc-300 font-mono mt-1 line-clamp-2">{result}</p>
              </div>
            )}
            
            {/* Selected prompts for merge (custom ones added) */}
            {selectedPromptsForMerge.filter(p => p !== result && !likedPrompts.some(x => x.prompt === p)).length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] text-cyan-400">Custom Prompts Added:</span>
                {selectedPromptsForMerge.filter(p => p !== result && !likedPrompts.some(x => x.prompt === p)).map((prompt, i) => (
                  <div 
                    key={`custom-${i}`}
                    className="p-3 rounded-lg border border-cyan-500 bg-cyan-900/20 relative"
                  >
                    <button
                      onClick={() => setSelectedPromptsForMerge(prev => prev.filter(p => p !== prompt))}
                      className="absolute top-2 right-2 text-zinc-400 hover:text-red-400"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                      </svg>
                    </button>
                    <p className="text-xs text-zinc-300 font-mono line-clamp-2 pr-6">{prompt}</p>
                  </div>
                ))}
              </div>
            )}
            
            {/* Liked prompts to merge */}
            {likedPrompts.length > 0 && (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-2">
                <span className="text-[10px] text-zinc-500">Liked Prompts:</span>
                {likedPrompts.map((item, i) => (
                  <div 
                    key={i}
                    onClick={() => {
                      if (selectedPromptsForMerge.includes(item.prompt)) {
                        setSelectedPromptsForMerge(prev => prev.filter(p => p !== item.prompt));
                      } else {
                        setSelectedPromptsForMerge(prev => [...prev, item.prompt]);
                      }
                    }}
                    className={`p-3 rounded-lg border cursor-pointer transition-all flex gap-3 ${
                      selectedPromptsForMerge.includes(item.prompt) 
                        ? 'border-purple-500 bg-purple-900/20' 
                        : 'border-white/10 hover:border-purple-500/50'
                    }`}
                  >
                    {item.thumbnail && (
                      <img src={item.thumbnail} alt="" className="w-12 h-12 rounded object-cover flex-shrink-0" />
                    )}
                    <p className="text-xs text-zinc-300 font-mono line-clamp-2 flex-1 min-w-0">{item.prompt}</p>
                  </div>
                ))}
              </div>
            )}
            
            <div className="flex gap-3">
              <button onClick={() => { setShowMergeModal(false); setCustomMergePrompt(''); setSelectedPromptsForMerge([]); }} className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors">
                CANCEL
              </button>
              <button 
                onClick={mergePrompts}
                disabled={selectedPromptsForMerge.length < 2 || mergeLoading}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 disabled:opacity-30 transition-colors"
              >
                {mergeLoading ? 'Merging...' : `MERGE ${selectedPromptsForMerge.length} PROMPTS`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ratings History Modal (Feature 16) */}
      {showRatingsModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-yellow-500/20 rounded-2xl w-full max-w-3xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                ⭐ Rated Prompts History
              </h3>
              <div className="flex gap-2">
                <button 
                  onClick={() => setPromptRatings([])}
                  className="text-[10px] text-red-400 hover:text-red-300"
                >
                  CLEAR ALL
                </button>
                <button onClick={() => setShowRatingsModal(false)} className="text-zinc-400 hover:text-white">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-2">
              {promptRatings.length === 0 ? (
                <p className="text-center text-zinc-500 py-8">No rated prompts yet. Rate prompts to track what works!</p>
              ) : (
                promptRatings.slice().reverse().map(rating => (
                  <div key={rating.id} className="p-4 bg-zinc-800/50 border border-white/5 rounded-xl">
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex gap-0.5">
                        {[1, 2, 3, 4, 5].map(star => (
                          <svg key={star} className={`w-4 h-4 ${star <= rating.rating ? 'text-yellow-400' : 'text-zinc-700'}`} fill="currentColor" viewBox="0 0 20 20">
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                          </svg>
                        ))}
                      </div>
                      <span className="text-[9px] text-zinc-500">{new Date(rating.timestamp).toLocaleDateString()}</span>
                    </div>
                    <p className="text-xs text-zinc-300 font-mono line-clamp-3">{rating.prompt}</p>
                    <button
                      onClick={() => { setResult(rating.prompt); setShowRatingsModal(false); }}
                      className="mt-2 text-[10px] text-purple-400 hover:text-purple-300"
                    >
                      USE THIS PROMPT
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Layout Customization Modal */}
      {showLayoutModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-cyan-500/20 rounded-2xl w-full max-w-3xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <svg className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z"/>
                </svg>
                Customize Layout
              </h3>
              <button onClick={() => setShowLayoutModal(false)} className="text-zinc-400 hover:text-white">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            
            <p className="text-xs text-zinc-500">Drag widgets to reorder. Click collapse to minimize. Changes are saved automatically.</p>
            
            <p className="text-[10px] text-zinc-500 italic">Drag widgets to reorder within or between columns.</p>
            
            <div className="grid grid-cols-2 gap-4 flex-1 overflow-y-auto">
              {/* Left Column Widgets */}
              <div 
                className="space-y-2 min-h-[200px] p-2 rounded-lg border border-dashed border-purple-500/20"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (layoutDragIndex === null) return;
                  const draggedWidget = widgetOrder[layoutDragIndex];
                  if (draggedWidget.column === 'left') return;
                  const leftWidgets = widgetOrder.filter(w => w.column === 'left');
                  const rightWidgets = widgetOrder.filter(w => w.column === 'right').filter(w => w.id !== draggedWidget.id);
                  const newLeft = [...leftWidgets, { ...draggedWidget, column: 'left' as const }];
                  setWidgetOrder([...newLeft, ...rightWidgets]);
                  setLayoutDragIndex(null);
                }}
              >
                <h4 className="text-[10px] text-purple-400 uppercase tracking-wider font-semibold sticky top-0 bg-zinc-900 py-1">Left Column</h4>
                {widgetOrder.filter(w => w.column === 'left').map((widget) => (
                  <div
                    key={widget.id}
                    draggable
                    onDragStart={() => setLayoutDragIndex(widgetOrder.findIndex(w => w.id === widget.id))}
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (layoutDragIndex === null) return;
                      const newOrder = [...widgetOrder];
                      const [dragged] = newOrder.splice(layoutDragIndex, 1);
                      let targetIdx = widgetOrder.findIndex(w => w.id === widget.id);
                      if (layoutDragIndex < targetIdx) targetIdx--;
                      dragged.column = 'left';
                      newOrder.splice(targetIdx, 0, dragged);
                      setWidgetOrder(newOrder);
                      setLayoutDragIndex(null);
                    }}
                    className={`flex items-center gap-2 p-3 bg-zinc-800/50 border rounded-lg cursor-grab active:cursor-grabbing transition-all ${
                      layoutDragIndex === widgetOrder.findIndex(w => w.id === widget.id)
                        ? 'border-cyan-500 opacity-50 scale-95'
                        : 'border-white/10 hover:border-cyan-500/30'
                    }`}
                  >
                    <span className="text-lg">{widget.icon}</span>
                    <span className="text-sm flex-1">{widget.title}</span>
                    <button onClick={(ev) => { ev.stopPropagation(); toggleWidgetCollapse(widget.id); }} className={`text-[10px] px-2 py-1 rounded ${widget.collapsed ? 'bg-zinc-700 text-zinc-400' : 'bg-cyan-600/20 text-cyan-400'}`}>
                      {widget.collapsed ? 'Hidden' : 'Visible'}
                    </button>
                    <svg className="w-4 h-4 text-zinc-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8h16M4 16h16"/></svg>
                  </div>
                ))}
              </div>
              
              {/* Right Column Widgets */}
              <div 
                className="space-y-2 min-h-[200px] p-2 rounded-lg border border-dashed border-pink-500/20"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (layoutDragIndex === null) return;
                  const draggedWidget = widgetOrder[layoutDragIndex];
                  if (draggedWidget.column === 'right') return;
                  const leftWidgets = widgetOrder.filter(w => w.column === 'left').filter(w => w.id !== draggedWidget.id);
                  const rightWidgets = widgetOrder.filter(w => w.column === 'right');
                  const newRight = [...rightWidgets, { ...draggedWidget, column: 'right' as const }];
                  setWidgetOrder([...leftWidgets, ...newRight]);
                  setLayoutDragIndex(null);
                }}
              >
                <h4 className="text-[10px] text-pink-400 uppercase tracking-wider font-semibold sticky top-0 bg-zinc-900 py-1">Right Column</h4>
                {widgetOrder.filter(w => w.column === 'right').map((widget) => (
                  <div
                    key={widget.id}
                    draggable
                    onDragStart={() => setLayoutDragIndex(widgetOrder.findIndex(w => w.id === widget.id))}
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (layoutDragIndex === null) return;
                      const newOrder = [...widgetOrder];
                      const [dragged] = newOrder.splice(layoutDragIndex, 1);
                      let targetIdx = widgetOrder.findIndex(w => w.id === widget.id);
                      if (layoutDragIndex < targetIdx) targetIdx--;
                      dragged.column = 'right';
                      newOrder.splice(targetIdx, 0, dragged);
                      setWidgetOrder(newOrder);
                      setLayoutDragIndex(null);
                    }}
                    className={`flex items-center gap-2 p-3 bg-zinc-800/50 border rounded-lg cursor-grab active:cursor-grabbing transition-all ${
                      layoutDragIndex === widgetOrder.findIndex(w => w.id === widget.id)
                        ? 'border-cyan-500 opacity-50 scale-95'
                        : 'border-white/10 hover:border-cyan-500/30'
                    }`}
                  >
                    <span className="text-lg">{widget.icon}</span>
                    <span className="text-sm flex-1">{widget.title}</span>
                    <button onClick={(ev) => { ev.stopPropagation(); toggleWidgetCollapse(widget.id); }} className={`text-[10px] px-2 py-1 rounded ${widget.collapsed ? 'bg-zinc-700 text-zinc-400' : 'bg-pink-600/20 text-pink-400'}`}>
                      {widget.collapsed ? 'Hidden' : 'Visible'}
                    </button>
                    <svg className="w-4 h-4 text-zinc-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8h16M4 16h16"/></svg>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="flex justify-between pt-4 border-t border-white/10">
              <button
                onClick={resetWidgetLayout}
                className="px-4 py-2 text-xs text-zinc-400 hover:text-white transition-colors"
              >
                Reset to Default
              </button>
              <button
                onClick={() => setShowLayoutModal(false)}
                className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 rounded-lg text-sm font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Liked Prompts Modal */}
      {showLikesModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-amber-500/20 rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <svg className="w-5 h-5 text-amber-400" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
                </svg>
                Liked Prompts ({likedPrompts.length})
              </h3>
              {likedPrompts.length > 0 && (
                <button 
                  onClick={clearAllLikes}
                  className="text-[10px] text-red-400 hover:text-red-300 transition-colors"
                >
                  CLEAR ALL
                </button>
              )}
            </div>
            <p className="text-zinc-500 text-xs">
              These prompts are used to learn your preferences. The more you like, the better "Surprise Me" becomes!
            </p>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-2">
              {likedPrompts.length === 0 ? (
                <div className="text-center py-12 text-zinc-600">
                  <svg className="w-12 h-12 mx-auto mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
                  </svg>
                  <p className="text-sm">No liked prompts yet</p>
                  <p className="text-xs mt-1">Generate prompts and click the heart to like them</p>
                </div>
              ) : (
                likedPrompts.map((item, idx) => (
                  <div key={idx} className="bg-zinc-800/50 border border-white/5 rounded-lg p-3 group relative flex gap-3">
                    {item.thumbnail && (
                      <img src={item.thumbnail} alt="" className="w-16 h-16 rounded-lg object-cover flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <button 
                        onClick={() => removeLike(idx)}
                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 transition-all"
                        title="Remove"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                        </svg>
                      </button>
                      <p className="text-xs text-zinc-400 line-clamp-3 pr-6">{item.prompt}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-[10px] text-zinc-600">#{idx + 1}</span>
                        <button 
                          onClick={() => {
                            setResult(item.prompt);
                            setShowLikesModal(false);
                          }}
                          className="text-[10px] text-purple-400 hover:text-purple-300"
                        >
                          USE THIS
                        </button>
                        <button 
                          onClick={() => {
                            setShowLikesModal(false);
                            setShowExtractModal(true);
                            extractElementsFromPrompt(item.prompt, item.thumbnail);
                          }}
                          className="text-[10px] text-emerald-400 hover:text-emerald-300"
                        >
                          EXTRACT
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <button 
              onClick={() => setShowLikesModal(false)} 
              className="w-full px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* ============ PROMPT ELEMENT EXTRACTION MODAL ============ */}
      {showExtractModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-emerald-500/20 rounded-2xl w-full max-w-4xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>
                </svg>
                Extract Reusable Elements
              </h3>
              <button onClick={() => { setShowExtractModal(false); setExtractedElements([]); }} className="text-zinc-400 hover:text-white">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            
            <p className="text-zinc-500 text-xs">
              AI analyzes your prompt and extracts specific elements you can save and reuse in future prompts.
            </p>
            
            {/* Thumbnail preview */}
            {image && (
              <div className="flex items-center gap-4 p-3 bg-zinc-800/50 rounded-lg border border-white/5">
                <img src={image} alt="Source" className="w-16 h-16 rounded-lg object-cover" />
                <div className="flex-1">
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Source Image Thumbnail</span>
                  <p className="text-xs text-zinc-400 mt-1">This thumbnail will be saved with extracted elements for reference</p>
                </div>
              </div>
            )}
            
            {/* Loading state */}
            {extracting && (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <div className="w-12 h-12 border-3 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin mx-auto mb-4" />
                  <p className="text-sm text-zinc-400">Analyzing prompt and extracting elements...</p>
                </div>
              </div>
            )}
            
            {/* Extracted elements */}
            {!extracting && extractedElements.length > 0 && (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-2">
                <div className="flex items-center justify-between sticky top-0 bg-zinc-900 py-2 z-10">
                  <span className="text-xs text-emerald-400 font-semibold">{extractedElements.length} elements extracted</span>
                  <button
                    onClick={saveAllExtractedElements}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs font-semibold transition-colors"
                  >
                    SAVE ALL TO LIBRARY
                  </button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {extractedElements.map((elem, idx) => (
                    <div key={idx} className="p-4 bg-zinc-800/50 border border-white/5 rounded-xl hover:border-emerald-500/30 transition-all group">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{ELEMENT_CATEGORIES.find(c => c.id === elem.category)?.icon || '📦'}</span>
                          <div>
                            <span className="text-xs text-emerald-400 uppercase tracking-wider font-semibold">
                              {ELEMENT_CATEGORIES.find(c => c.id === elem.category)?.label || elem.category}
                            </span>
                            <h4 className="text-sm text-white font-medium">{elem.label}</h4>
                          </div>
                        </div>
                        <button
                          onClick={() => saveElementToLibrary(elem)}
                          className="opacity-0 group-hover:opacity-100 px-3 py-1 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-[10px] font-semibold transition-all"
                        >
                          SAVE
                        </button>
                      </div>
                      <p className="text-xs text-zinc-400 line-clamp-3 bg-zinc-900/50 rounded p-2 font-mono">{elem.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {/* No elements found */}
            {!extracting && extractedElements.length === 0 && (
              <div className="text-center py-12 text-zinc-600">
                <svg className="w-12 h-12 mx-auto mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>
                </svg>
                <p className="text-sm">No elements extracted yet</p>
                <p className="text-xs mt-1">AI is analyzing your prompt...</p>
              </div>
            )}
            
            <div className="flex gap-3 pt-4 border-t border-white/10">
              <button 
                onClick={() => { setShowExtractModal(false); setExtractedElements([]); }}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors"
              >
                CLOSE
              </button>
              <button 
                onClick={() => setShowElementLibrary(true)}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 transition-colors"
              >
                VIEW LIBRARY ({promptElements.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ CAMERA THUMBNAIL MANAGER MODAL ============ */}
      {showCameraThumbnailManager && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-cyan-500/20 rounded-2xl w-full max-w-4xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <svg className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                </svg>
                Camera Thumbnail Manager
              </h3>
              <button
                onClick={() => setShowCameraThumbnailManager(false)}
                className="text-zinc-400 hover:text-white transition-colors p-1"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            
            {/* Instructions and base prompt */}
            <div className="bg-zinc-800/50 rounded-lg p-4 space-y-3 border border-cyan-500/10">
              <div className="text-sm text-zinc-300">
                Add visual thumbnails to camera presets. <span className="text-cyan-400">Click a preset to select it, then paste (Cmd+V) an image.</span>
              </div>
              {focusedCameraForPaste && (
                <div className="flex items-center gap-2 text-xs text-green-400 bg-green-900/20 rounded-lg px-3 py-2 border border-green-500/30">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  Ready to paste into: <strong>{CAMERAS.find(c => c.id === focusedCameraForPaste)?.label}</strong>
                  <span className="text-green-300/70">(Cmd+V)</span>
                </div>
              )}
              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 uppercase tracking-wider block">Base Prompt for Generating Thumbnails</label>
                <textarea
                  value={thumbnailBasePrompt}
                  onChange={(e) => setThumbnailBasePrompt(e.target.value)}
                  className="w-full bg-zinc-900 border border-cyan-500/30 rounded-lg p-3 text-sm focus:ring-1 focus:ring-cyan-600 outline-none resize-none h-16"
                  placeholder="Enter a base prompt that will be combined with each camera's characteristics..."
                />
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  onClick={generateAllThumbnails}
                  disabled={thumbnailGenerating || !apiKey}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2"
                >
                  {thumbnailGenerating ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                    </svg>
                  )}
                  {thumbnailGenerating ? 'Generating...' : 'Generate Thumbnails'}
                </button>
                <span className="text-[10px] text-zinc-500" title={`Using ${grokImageModel}`}>
                  {grokImageModel}
                </span>
                <button
                  onClick={copyAllThumbnailPrompts}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 rounded-lg text-xs font-semibold transition-colors flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"/>
                  </svg>
                  Copy All Prompts for ComfyUI
                </button>
                <span className="text-[10px] text-zinc-500 self-center">
                  Generate via Grok API or ComfyUI, then paste/upload
                </span>
              </div>
            </div>
            
            {/* Hidden file input */}
            <input
              type="file"
              ref={cameraThumbnailInputRef}
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && selectedCameraForThumbnail) {
                  handleCameraThumbnailUpload(selectedCameraForThumbnail, file);
                  setSelectedCameraForThumbnail(null);
                }
                e.target.value = '';
              }}
              className="hidden"
            />
            
            {/* Camera presets grid */}
            <div className="flex-1 overflow-y-auto">
              <div className="grid grid-cols-4 gap-3">
                {CAMERAS.filter(c => c.id !== 'none' && c.id !== 'custom').map(cam => (
                  <div 
                    key={cam.id}
                    onClick={() => setFocusedCameraForPaste(cam.id)}
                    className={`relative group bg-zinc-800/50 rounded-lg p-3 border transition-all cursor-pointer ${
                      focusedCameraForPaste === cam.id 
                        ? 'border-green-500 ring-2 ring-green-500/30 bg-green-900/10' 
                        : cameraThumbnails[cam.id] 
                          ? 'border-cyan-500/30 hover:border-cyan-500/50' 
                          : 'border-zinc-700/50 hover:border-cyan-500/20'
                    }`}
                  >
                    {/* Selected indicator */}
                    {focusedCameraForPaste === cam.id && (
                      <div className="absolute -top-2 -right-2 bg-green-500 text-white text-[8px] px-1.5 py-0.5 rounded-full font-bold z-10">
                        PASTE HERE
                      </div>
                    )}
                    
                    {/* Thumbnail or placeholder */}
                    <div className={`aspect-square rounded-lg overflow-hidden mb-2 bg-zinc-900 flex items-center justify-center ${
                      focusedCameraForPaste === cam.id && !cameraThumbnails[cam.id] ? 'border-2 border-dashed border-green-500/50' : ''
                    }`}>
                      {cameraThumbnails[cam.id] ? (
                        <img 
                          src={cameraThumbnails[cam.id]} 
                          alt={cam.label}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className={`text-center p-2 ${focusedCameraForPaste === cam.id ? 'text-green-400' : 'text-zinc-600'}`}>
                          <svg className="w-8 h-8 mx-auto mb-1 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                          </svg>
                          <span className="text-[9px]">{focusedCameraForPaste === cam.id ? 'Cmd+V to paste' : 'Click to select'}</span>
                        </div>
                      )}
                    </div>
                    
                    {/* Camera name */}
                    <div className="text-[10px] font-medium text-cyan-300 truncate" title={cam.label}>
                      {cam.label}
                    </div>
                    <div className="text-[8px] text-zinc-500 truncate mt-0.5" title={cam.characteristics}>
                      {cam.characteristics.slice(0, 50)}...
                    </div>
                    
                    {/* Action buttons */}
                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => {
                          setSelectedCameraForThumbnail(cam.id);
                          cameraThumbnailInputRef.current?.click();
                        }}
                        className="p-1.5 bg-cyan-600 hover:bg-cyan-500 rounded text-white transition-colors"
                        title="Upload thumbnail"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
                        </svg>
                      </button>
                      <button
                        onClick={() => {
                          const prompt = generateThumbnailPrompt(cam.id);
                          navigator.clipboard.writeText(prompt);
                        }}
                        className="p-1.5 bg-zinc-700 hover:bg-zinc-600 rounded text-white transition-colors"
                        title="Copy prompt"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2"/>
                        </svg>
                      </button>
                      {cameraThumbnails[cam.id] && (
                        <button
                          onClick={() => deleteCameraThumbnail(cam.id)}
                          className="p-1.5 bg-red-600 hover:bg-red-500 rounded text-white transition-colors"
                          title="Delete thumbnail"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            
            {/* Stats */}
            <div className="flex items-center justify-between pt-3 border-t border-zinc-700/50">
              <span className="text-[10px] text-zinc-500">
                {Object.keys(cameraThumbnails).length} of {CAMERAS.filter(c => c.id !== 'none' && c.id !== 'custom').length} presets have thumbnails
              </span>
              <button
                onClick={() => setShowCameraThumbnailManager(false)}
                className="px-4 py-2 bg-zinc-700 hover:bg-zinc-600 rounded-lg text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ PROMPT ELEMENT LIBRARY MODAL ============ */}
      {showElementLibrary && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-6" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          <div className="bg-zinc-900 border border-cyan-500/20 rounded-2xl w-full max-w-5xl p-6 space-y-4 shadow-2xl animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <svg className="w-5 h-5 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
                </svg>
                Prompt Element Library ({promptElements.length})
              </h3>
              <div className="flex items-center gap-2">
                {promptElements.length > 0 && (
                  <button 
                    onClick={() => { if(confirm('Delete all saved elements?')) setPromptElements([]); }}
                    className="text-[10px] text-red-400 hover:text-red-300 transition-colors"
                  >
                    CLEAR ALL
                  </button>
                )}
                <button onClick={() => setShowElementLibrary(false)} className="text-zinc-400 hover:text-white">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>
            
            <p className="text-zinc-500 text-xs">
              Your saved prompt elements organized by category. Click an element to copy it, or select multiple to inject into your current prompt.
            </p>
            
            {/* Search and Filter Bar */}
            <div className="flex gap-3 items-center">
              <div className="flex-1 relative">
                <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
                <input
                  type="text"
                  placeholder="Search elements..."
                  value={elementLibrarySearch}
                  onChange={(e) => setElementLibrarySearch(e.target.value)}
                  className="w-full bg-zinc-800 border border-white/5 rounded-lg pl-10 pr-4 py-2 text-sm focus:ring-1 focus:ring-cyan-600 outline-none"
                />
              </div>
              <select
                value={elementLibraryFilter}
                onChange={(e) => setElementLibraryFilter(e.target.value as any)}
                className="bg-zinc-800 border border-white/5 rounded-lg px-4 py-2 text-sm focus:ring-1 focus:ring-cyan-600 outline-none"
              >
                <option value="all">All Categories</option>
                {ELEMENT_CATEGORIES.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.icon} {cat.label}</option>
                ))}
              </select>
            </div>
            
            {/* Add Manual Element Section */}
            <div className="p-4 bg-zinc-800/30 rounded-xl border border-dashed border-cyan-500/30 space-y-3">
              <div className="flex items-center gap-2 text-xs text-cyan-400 font-semibold uppercase tracking-wider">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                </svg>
                Add Custom Element
              </div>
              <div className="grid grid-cols-12 gap-3">
                <select
                  value={manualElementCategory}
                  onChange={(e) => setManualElementCategory(e.target.value as PromptElementCategory)}
                  className="col-span-3 bg-zinc-900 border border-white/10 rounded-lg px-3 py-2 text-sm focus:ring-1 focus:ring-cyan-600 outline-none"
                >
                  {ELEMENT_CATEGORIES.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.icon} {cat.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Label (e.g., 'Golden Hour')"
                  value={manualElementLabel}
                  onChange={(e) => setManualElementLabel(e.target.value)}
                  className="col-span-3 bg-zinc-900 border border-white/10 rounded-lg px-3 py-2 text-sm focus:ring-1 focus:ring-cyan-600 outline-none"
                />
                <input
                  type="text"
                  placeholder="Value (the text to inject)"
                  value={manualElementValue}
                  onChange={(e) => setManualElementValue(e.target.value)}
                  className="col-span-5 bg-zinc-900 border border-white/10 rounded-lg px-3 py-2 text-sm focus:ring-1 focus:ring-cyan-600 outline-none"
                />
                <button
                  onClick={addManualElement}
                  disabled={!manualElementValue.trim()}
                  className="col-span-1 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-30 rounded-lg text-xs font-semibold transition-colors"
                >
                  +
                </button>
              </div>
            </div>
            
            {/* Elements Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-2">
              {getFilteredElements().length === 0 ? (
                <div className="text-center py-12 text-zinc-600">
                  <svg className="w-12 h-12 mx-auto mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
                  </svg>
                  <p className="text-sm">No elements in your library yet</p>
                  <p className="text-xs mt-1">Extract elements from prompts you like, or add them manually above</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {getFilteredElements().map(elem => (
                    <div 
                      key={elem.id} 
                      className={`p-4 bg-zinc-800/50 border rounded-xl transition-all group relative ${
                        selectedElementsToInject.includes(elem.id)
                          ? 'border-teal-500 bg-teal-900/20'
                          : 'border-white/5 hover:border-cyan-500/30'
                      }`}
                    >
                      {/* Selection checkbox */}
                      <div className="absolute top-3 right-3">
                        <input
                          type="checkbox"
                          checked={selectedElementsToInject.includes(elem.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedElementsToInject(prev => [...prev, elem.id]);
                            } else {
                              setSelectedElementsToInject(prev => prev.filter(id => id !== elem.id));
                            }
                          }}
                          className="w-4 h-4 rounded border-white/10 bg-zinc-800 text-teal-600 focus:ring-0 cursor-pointer"
                        />
                      </div>
                      
                      {/* Thumbnail and header */}
                      <div className="flex items-start gap-3 mb-3">
                        {elem.thumbnail ? (
                          <img src={elem.thumbnail} alt="" className="w-12 h-12 rounded-lg object-cover" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-zinc-700 flex items-center justify-center text-2xl">
                            {ELEMENT_CATEGORIES.find(c => c.id === elem.category)?.icon || '📦'}
                          </div>
                        )}
                        <div className="flex-1 min-w-0 pr-6">
                          <span className="text-[10px] text-cyan-400 uppercase tracking-wider font-semibold">
                            {ELEMENT_CATEGORIES.find(c => c.id === elem.category)?.label || elem.category}
                          </span>
                          <h4 className="text-sm text-white font-medium truncate">{elem.label}</h4>
                          <span className="text-[9px] text-zinc-600">{new Date(elem.timestamp).toLocaleDateString()}</span>
                        </div>
                      </div>
                      
                      {/* Value */}
                      <p className="text-xs text-zinc-400 line-clamp-3 bg-zinc-900/50 rounded p-2 font-mono mb-3">{elem.value}</p>
                      
                      {/* Actions */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(elem.value);
                          }}
                          className="flex-1 px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 rounded-lg text-[10px] font-semibold transition-colors"
                        >
                          COPY
                        </button>
                        <button
                          onClick={() => deleteElementFromLibrary(elem.id)}
                          className="px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg text-[10px] font-semibold transition-colors"
                        >
                          DELETE
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            {/* Footer Actions */}
            <div className="flex gap-3 pt-4 border-t border-white/10">
              <button 
                onClick={() => setShowElementLibrary(false)}
                className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 transition-colors"
              >
                CLOSE
              </button>
              {selectedElementsToInject.length > 0 && (
                <button 
                  onClick={() => {
                    setShowElementLibrary(false);
                    setShowInjectPanel(true);
                  }}
                  className="flex-1 px-4 py-3 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-500 transition-colors"
                >
                  INJECT {selectedElementsToInject.length} SELECTED
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <footer className="mt-20 py-10 px-6 border-t border-white/5 text-center">
        <p className="text-[8px] text-zinc-600 uppercase tracking-[0.3em]">
          End of Line &copy; {new Date().getFullYear()} Art Visionary Systems • Powered by Grok
        </p>
      </footer>
    </div>
  );
};

export default App;
