// Port of the Studio optical and GLSL-Color-Functions passes in studio-shader.ts.
// See THIRD_PARTY_NOTICES.md for the original MIT notices.
export const webGpuStudioShader = /* wgsl */ `
struct Params {
  viewport: vec2f,
  targetSize: vec2f,
  rect: vec4f,
  shape: vec4f,
  refraction: vec4f,
  fresnel: vec4f,
  glare: vec4f,
  glareDirection: vec2f,
  origin: vec2f,
  tint: vec4f,
  bounds: vec4f,
  info: vec4f,
  flags: vec4f,
  kernel: array<vec4f, 100>,
}

@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;
@group(0) @binding(3) var blurred: texture_2d<f32>;

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> VertexOutput {
  let positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f(3.0, -1.0),
    vec2f(-1.0, 3.0),
  );
  let p = positions[index];
  var output: VertexOutput;
  output.position = vec4f(p, 0.0, 1.0);
  output.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return output;
}

fn sdf(point: vec2f, size: vec2f, requestedRadius: f32, roundness: f32) -> f32 {
  let d = abs(point - size * 0.5) - size * 0.5;
  let radius = clamp(requestedRadius, 0.0, min(size.x, size.y) * 0.5);
  if (radius > 0.0 && d.x > -radius && d.y > -radius) {
    let corner = abs(point - size * 0.5) - size * 0.5 + vec2f(radius);
    let n = max(2.0, roundness);
    return pow(pow(abs(corner.x), n) + pow(abs(corner.y), n), 1.0 / n) - radius;
  }
  return min(max(d.x, d.y), 0.0) + length(max(d, vec2f(0.0)));
}

fn distanceAt(point: vec2f) -> f32 {
  return sdf(point - params.rect.xy, params.rect.zw, params.shape.x, params.shape.y);
}

fn tileUV(uv: vec2f) -> vec2f {
  return (uv * params.targetSize - params.origin) / vec2f(textureDimensions(source));
}

fn sampleSource(uv: vec2f) -> vec4f {
  return textureSampleLevel(source, sourceSampler, tileUV(uv), 0.0);
}

fn blurAt(uv: vec2f) -> vec4f {
  return textureSampleLevel(source, sourceSampler, tileUV(clamp(uv, params.bounds.xy, params.bounds.zw)), 0.0);
}

fn blur(uv: vec2f, axis: vec2f) -> vec4f {
  var value = blurAt(uv) * params.flags.y;
  for (var i = 0u; i < u32(params.flags.z); i++) {
    let pair = params.kernel[i].xy;
    let delta = axis * pair.x;
    value += (blurAt(uv + delta) + blurAt(uv - delta)) * pair.y;
  }
  return value;
}

@fragment fn horizontal(input: VertexOutput) -> @location(0) vec4f {
  return blur((input.position.xy + params.origin) / params.targetSize, vec2f(1.0 / params.targetSize.x, 0.0));
}

@fragment fn vertical(input: VertexOutput) -> @location(0) vec4f {
  return blur((input.position.xy + params.origin) / params.targetSize, vec2f(0.0, 1.0 / params.targetSize.y));
}

fn sampleBlurred(uv: vec2f) -> vec4f {
  return textureSampleLevel(blurred, sourceSampler, tileUV(uv), 0.0);
}

fn dispersed(center: vec2f, offset: vec2f, amount: f32, gate: f32) -> vec3f {
  let shift = 0.0025 * params.refraction.w * gate;
  let red = center + offset * (1.0 + shift);
  let green = center + offset;
  let blue = center + offset * (1.0 - shift);
  let sharp = vec3f(sampleSource(red).r, sampleSource(green).g, sampleSource(blue).b);
  let soft = vec3f(sampleBlurred(red).r, sampleBlurred(green).g, sampleBlurred(blue).b);
  return mix(sharp, soft, amount);
}

const PI: f32 = 3.14159265359;
const D65_WHITE = vec3f(0.95045592705, 1.0, 1.08905775076);
const RGB_TO_XYZ_M = mat3x3f(
  0.4124, 0.3576, 0.1805,
  0.2126, 0.7152, 0.0722,
  0.0193, 0.1192, 0.9505,
);
const XYZ_TO_RGB_M = mat3x3f(
  3.2406255, -1.537208, -0.4986286,
  -0.9689307, 1.8757561, 0.0415175,
  0.0557101, -0.2040211, 1.0569959,
);

fn uncmp(value: f32) -> f32 {
  return select(value / 12.92, pow((value + 0.055) / 1.055, 2.4), value > 0.04045);
}

fn comp(value: f32) -> f32 {
  return select(12.92 * value, 1.055 * pow(max(0.0, value), 0.41666666666) - 0.055, value > 0.0031308);
}

fn rgbToXyz(value: vec3f) -> vec3f {
  return vec3f(uncmp(value.x), uncmp(value.y), uncmp(value.z)) * RGB_TO_XYZ_M;
}

fn xyzF(value: f32) -> f32 {
  return select(7.78703703704 * value + 0.137931034, pow(value, 0.333333333), value > 0.00885645167);
}

fn srgbToLab(value: vec3f) -> vec3f {
  let xyz = rgbToXyz(value) / D65_WHITE;
  let scaled = vec3f(xyzF(xyz.x), xyzF(xyz.y), xyzF(xyz.z));
  return vec3f(116.0 * scaled.y - 16.0, 500.0 * (scaled.x - scaled.y), 200.0 * (scaled.y - scaled.z));
}

fn srgbToLch(value: vec3f) -> vec3f {
  let lab = srgbToLab(value);
  return vec3f(lab.x, sqrt(dot(lab.yz, lab.yz)), atan2(lab.z, lab.y));
}

fn labXyz(value: f32) -> f32 {
  let cubic = value * value * value;
  return select(0.12841854934 * (value - 0.137931034), cubic, value > 0.206897);
}

fn lchToSrgb(value: vec3f) -> vec3f {
  let w = (value.x + 16.0) / 116.0;
  let lab = vec3f(value.x, value.y * cos(value.z), value.y * sin(value.z));
  let xyz = D65_WHITE * vec3f(
    labXyz(w + lab.y / 500.0),
    labXyz(w),
    labXyz(w - lab.z / 200.0),
  );
  let rgb = xyz * XYZ_TO_RGB_M;
  return vec3f(comp(rgb.x), comp(rgb.y), comp(rgb.z));
}

fn normalAt(point: vec2f) -> vec2f {
  let h = 1.0 / params.info.x;
  let gradient = vec2f(
    distanceAt(point + vec2f(h, 0.0)) - distanceAt(point - vec2f(h, 0.0)),
    distanceAt(point + vec2f(0.0, h)) - distanceAt(point - vec2f(0.0, h)),
  ) / (2.0 * h);
  return vec2f(gradient.x, -gradient.y) *
    (1.414213562 * 1000.0 / (params.viewport.y * params.info.x));
}

fn edgeHighlight(distance: f32, range: f32, hardness: f32) -> f32 {
  if (range <= 0.0) {
    return 0.0;
  }
  let value = 1.0 - distance / 1500.0 * pow(500.0 / range, 2.0) + hardness;
  return pow(clamp(value, 0.0, 1.0), 5.0);
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
  let uv = input.position.xy / params.targetSize;
  let point = uv * params.viewport;
  let distance = distanceAt(point);
  let aa = 0.001 * params.viewport.y;
  let coverage = 1.0 - smoothstep(-aa, aa, distance);
  if (coverage <= 0.0) { return sampleSource(uv); }
  let depth = -distance;
  let paneH = min(params.rect.z, params.rect.w);
  let band = min(params.refraction.x, 0.25 * paneH);
  var rimT = 0.0;
  var edgeFactor = 0.0;
  if (band > 0.0 && depth < band) {
    rimT = clamp(1.0 - depth / band, 0.0, 1.0);
    edgeFactor = 1.0 - sqrt(max(0.0, 1.0 - rimT * rimT));
  }
  let p = point - params.rect.xy - params.rect.zw * 0.5;
  var body = vec2f(0.0);
  if (params.info.z < 1.0) {
    // A demagnifying lens scales the whole body uniformly so straight scene
    // edges stay straight. Only the outermost ring fades to avoid a hard seam.
    let rimFade = smoothstep(0.0, 1.5, max(depth, 0.0));
    body = -p * (1.0 - 1.0 / params.info.z) * rimFade;
  } else if (params.flags.w > 0.5 && params.info.z > 1.0) {
    // The iOS magnifying lens stays sharp in the middle and swells toward the
    // rim, so nearby content bulges outward instead of scaling flat.
    let rimFade = smoothstep(0.0, 1.5, max(depth, 0.0));
    let radial = select(0.0, clamp(length(p) / (0.5 * paneH), 0.0, 1.0), paneH > 0.0);
    let bulge = 1.0 - 0.15 * radial * radial;
    body = p * ((1.0 / params.info.z) * bulge - 1.0) * rimFade;
  } else {
    let bodyWeight = smoothstep(0.0, min(params.rect.z, params.rect.w) * 0.2, max(depth, 0.0));
    body = -p * (1.0 - 1.0 / params.info.z) * bodyWeight;
    body *= max(depth, 0.0) / max(max(depth, 0.0) + length(body), 0.0001);
  }
  let center = uv + body / params.viewport;
  let normal = normalAt(point);
  let normalLen = length(normal);
  let nn = select(vec2f(0.0, -1.0), normal / normalLen, normalLen > 0.000001);
  var color: vec3f;
  if (edgeFactor <= 0.0) {
    if (params.flags.w > 0.5 && params.refraction.w > 0.001) {
      let spread = params.refraction.w * 0.0015;
      let bodyUv = body / params.viewport;
      color = vec3f(
        sampleBlurred(uv + bodyUv * (1.0 + spread)).r,
        sampleBlurred(center).g,
        sampleBlurred(uv + bodyUv * (1.0 - spread)).b
      );
    } else {
      color = sampleBlurred(center).rgb;
    }
    color = mix(color, params.tint.rgb, params.tint.a * 0.8);
  } else {
    // Screen UVs in WebGPU increase downwards. Glare still uses the optical
    // normal in the original reference coordinate system.
    let peak = min(0.5 * paneH, 60.0) * (params.refraction.z / 1.4) * (params.refraction.y / 0.05);
    let offset = -nn * peak * edgeFactor * params.info.x *
      vec2f(1.0 / params.viewport.x, -1.0 / params.viewport.y);
    let edgeHeight = select(0.0, clamp(depth / band, 0.0, 1.0), band > 0.0);
    let gate = select(smoothstep(0.6, 1.0, rimT), 0.8 * smoothstep(0.3, 0.96, rimT), params.flags.w > 0.5);
    let blurredPixel = dispersed(center, offset, select(edgeHeight, 1.0, params.flags.x > 0.5), gate);
    color = mix(blurredPixel, params.tint.rgb, params.tint.a * 0.8);
    if (params.flags.w < 0.5) {
      let luma = dot(color, vec3f(0.299, 0.587, 0.114));
      let lobe = pow(abs(nn.y), 2.0 + params.fresnel.y * 4.0);
      let inset = max(depth - 1.0, 0.0);
      let tail = max(params.fresnel.x * 0.27, 1.0);
      let rimLight = lobe * (0.7 * exp(-inset / (tail * 0.19)) + 0.3 * exp(-inset / tail));
      color += vec3f(1.0) * rimLight * params.fresnel.z * pow(clamp(1.0 - luma, 0.0, 1.0), 0.3);
      let hair = smoothstep(1.2, 0.0, depth) * (1.0 - abs(nn.y));
      color = max(color - vec3f(1.0) * hair * params.fresnel.z * 0.6, vec3f(0.0));
    }
    let glareGeometry = edgeHighlight(depth, params.glare.x, params.glare.y);
    let direction = select(vec2f(1.0, 0.0), normalize(normal), normalLen > 0.000001);
    var angle = atan2(direction.y, direction.x);
    if (angle < 0.0) {
      angle += 2.0 * PI;
    }
    angle = (angle - PI / 4.0 + params.glareDirection.y) * 2.0;
    let farSide = (angle > PI * 1.5 && angle < PI * 3.5) || angle < -PI * 0.5;
    var glareAngle = (0.5 + sin(angle) * 0.5) *
      select(1.2, 1.2 * params.glareDirection.x, farSide) * params.glare.z;
    glareAngle = clamp(pow(max(glareAngle, 0.0), 0.1 + params.glare.w * 2.0), 0.0, 1.0);
    var glareLch = srgbToLch(mix(blurredPixel, params.tint.rgb, params.tint.a * 0.5));
    glareLch.x = clamp(glareLch.x + 150.0 * glareAngle * glareGeometry, 0.0, 120.0);
    glareLch.y += 30.0 * glareAngle * glareGeometry;
    color = mix(color, lchToSrgb(glareLch), glareAngle * glareGeometry * normalLen);
  }
  if (params.flags.w > 0.5 && depth < 64.0) {
    let luma = dot(color, vec3f(0.299, 0.587, 0.114));
    let vertical = abs(nn.y);
    let arc = vertical * vertical;
    let side = 1.0 - vertical;
    let inset = max(depth, 0.0);
    let line = exp(-abs(inset - 0.7) / 0.9);
    let soft = max(params.fresnel.x * 0.18, 1.6);
    let glow = exp(-inset / soft) * (arc + side * 0.68);
    let inner = exp(-inset / (soft * 1.9)) * (arc * 0.24 + side * 0.16);
    let trough = smoothstep(1.1, 2.0, inset) * (1.0 - smoothstep(2.0, 3.8, inset));
    color *= 1.0 - trough * (0.14 + 0.14 * arc) * (0.35 + 0.65 * params.fresnel.z);
    var specColor = mix(vec3f(1.0), params.tint.rgb, 0.14);
    specColor = mix(specColor, vec3f(0.8, 0.95, 1.0), side * 0.22);
    let spec = clamp((line * (0.55 + 0.45 * arc) + glow * 0.55 + inner * 0.45) * params.fresnel.z * pow(clamp(1.0 - luma, 0.0, 1.0), 0.25), 0.0, 1.0);
    color = mix(color, specColor, spec);
    color *= 1.0 - 0.08 * exp(-inset / 0.9);
  }
  let base = sampleSource(uv);
  color = mix(base.rgb, color, coverage * params.info.y);
  return vec4f(color, 1.0);
}
`
