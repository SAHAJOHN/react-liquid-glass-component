// Port of the Studio optical and GLSL-Color-Functions passes in studio-shader.ts.
// See THIRD_PARTY_NOTICES.md for the original MIT notices.
import { compactShader } from '../shader-source'
export const webGpuStudioShader = compactShader(`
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

fn iosSurface(point: vec2f) -> vec3f {
  let size = params.rect.zw;
  let center = point - params.rect.xy - size * 0.5;
  let d = abs(center) - size * 0.5;
  let r = clamp(params.shape.x, 0.0, min(size.x, size.y) * 0.5);
  var value: f32;
  var grad: vec2f;
  if (r > 0.0 && d.x > -r && d.y > -r) {
    let q = max(d + vec2f(r), vec2f(0.0));
    let n = max(2.0, params.shape.y);
    let qx = pow(q.x, n);
    let qy = pow(q.y, n);
    let sum = max(qx + qy, 0.00000001);
    value = pow(sum, 1.0 / n) - r;
    let scale = pow(sum, 1.0 / n - 1.0);
    grad = vec2f(
      pow(q.x, n - 1.0) * scale * sign(center.x),
      pow(q.y, n - 1.0) * scale * sign(center.y),
    );
  } else {
    let outside = max(d, vec2f(0.0));
    let lengthOut = length(outside);
    value = min(max(d.x, d.y), 0.0) + lengthOut;
    if (lengthOut > 0.0) {
      grad = outside / lengthOut * sign(center);
    } else if (d.x > d.y) {
      grad = vec2f(sign(center.x), 0.0);
    } else {
      grad = vec2f(0.0, sign(center.y));
    }
  }
  let gradLength = length(grad);
  var normal = vec2f(0.0, -1.0);
  if (gradLength > 0.000001) {
    normal = vec2f(grad.x, -grad.y) / gradLength;
  }
  return vec3f(value, normal);
}

fn iosRefract(centerPoint: vec2f, offset: vec2f, blurMix: f32, gate: f32, chromaScale: f32) -> vec3f {
  if (params.refraction.w > 0.001) {
    let spread = params.refraction.w * 0.012 * gate;
    let lensCenter = (params.rect.xy + params.rect.zw * 0.5) / params.viewport;
    let chroma = (centerPoint - lensCenter) * (params.refraction.w * 0.0014 * chromaScale);
    let redUv = centerPoint + offset * (1.0 + spread) + chroma;
    let greenUv = centerPoint + offset;
    let blueUv = centerPoint + offset * (1.0 - spread) - chroma;
    let soft = vec3f(
      sampleBlurred(redUv).r,
      sampleBlurred(greenUv).g,
      sampleBlurred(blueUv).b,
    );
    if (blurMix > 0.999) { return soft; }
    let sharp = vec3f(
      sampleSource(redUv).r,
      sampleSource(greenUv).g,
      sampleSource(blueUv).b,
    );
    return mix(sharp, soft, blurMix);
  }
  let soft = sampleBlurred(centerPoint + offset).rgb;
  if (blurMix > 0.999) { return soft; }
  return mix(sampleSource(centerPoint + offset).rgb, soft, blurMix);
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
  let isIos = params.flags.w > 0.5;
  var distance: f32;
  var nn: vec2f;
  if (isIos) {
    let surface = iosSurface(point);
    distance = surface.x;
    nn = surface.yz;
  } else {
    distance = distanceAt(point);
    nn = vec2f(0.0, 1.0);
  }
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
    edgeFactor = select(
      1.0 - sqrt(max(0.0, 1.0 - rimT * rimT)),
      rimT * rimT,
      isIos,
    );
  }
  let p = point - params.rect.xy - params.rect.zw * 0.5;
  var body = vec2f(0.0);
  if (params.info.z < 1.0) {
    // A demagnifying lens scales the whole body uniformly so straight scene
    // edges stay straight. Only the outermost ring fades to avoid a hard seam.
    let rimFade = smoothstep(0.0, 1.5, max(depth, 0.0));
    body = -p * (1.0 - 1.0 / params.info.z) * rimFade;
  } else if (isIos) {
    if (params.info.z > 1.0) {
      // iOS loupe: magnify the body and swell toward the rim.
      let rimFade = smoothstep(0.0, 1.5, max(depth, 0.0));
      let radial = select(0.0, clamp(length(p) / (0.5 * paneH), 0.0, 1.0), paneH > 0.0);
      let local = 1.0 + (params.info.z - 1.0) * radial * radial;
      body = p * (1.0 / local - 1.0) * rimFade;
    }
  } else {
    let bodyWeight = smoothstep(0.0, min(params.rect.z, params.rect.w) * 0.2, max(depth, 0.0));
    body = -p * (1.0 - 1.0 / params.info.z) * bodyWeight;
    body *= max(depth, 0.0) / max(max(depth, 0.0) + length(body), 0.0001);
  }
  let center = uv + body / params.viewport;
  var color: vec3f;
  if (isIos) {
    if (edgeFactor <= 0.0) {
      let sampled = iosRefract(uv, body / params.viewport, 1.0, 1.0, 1.0);
      color = mix(sampled, params.tint.rgb, params.tint.a * 0.8);
    } else {
      let strength = (params.refraction.z / 1.4) * (params.refraction.y / 0.05);
      let sizeScale = mix(0.85, 1.15, smoothstep(80.0, 520.0, paneH));
      var peak = min(band * 0.42 * strength * sizeScale, band * 0.47);
      let offset = -nn * peak * edgeFactor *
        vec2f(1.0 / params.viewport.x, -1.0 / params.viewport.y);
      let blurMix = select(clamp(depth / band, 0.0, 1.0), 1.0, params.flags.x > 0.5);
      let gate = smoothstep(0.2, 0.9, rimT);
      let refracted = iosRefract(uv + body / params.viewport, offset, blurMix, gate, 0.0);
      let tintMask = mix(1.0, 0.3, rimT);
      color = mix(refracted, params.tint.rgb, params.tint.a * 0.8 * tintMask);
    }
    let luma = dot(color, vec3f(0.2126, 0.7152, 0.0722));
    if (params.flags.w > 1.5) {
      color = mix(vec3f(luma), color, 1.05);
      color *= 1.0 - 0.32 * smoothstep(0.45, 0.9, luma);
    } else {
      color = mix(vec3f(luma), color, 1.1);
      let bright = smoothstep(0.35, 0.95, luma);
      color = mix(color, vec3f(1.0), 0.05 * bright);
      color = mix(color, vec3f(0.015, 0.02, 0.03), 0.05 * (1.0 - bright));
    }
    let reach = max(band * 2.2, 6.0);
    if (depth < reach) {
      let inset = max(depth, 0.0);
      let specStrength = clamp(
        clamp(params.fresnel.z / 0.2, 0.0, 2.0) *
          (0.35 + 0.65 * clamp(params.glare.z / 0.9, 0.0, 1.5)),
        0.0,
        1.8,
      );
      let lightDir = vec2f(cos(PI + params.glareDirection.y), sin(PI + params.glareDirection.y));
      let ndl = dot(nn, lightDir);
      let lit = max(ndl, 0.0);
      let shade = max(-ndl, 0.0);
      let lightMix = clamp(pow(lit, 1.6) + 0.18 * max(nn.y, 0.0), 0.0, 1.0);
      let darkMix = clamp(pow(shade, 1.3) + 0.22 * max(-nn.y, 0.0), 0.0, 1.0);
      let softWidth = clamp(band * 0.3, 1.5, 7.0);
      let innerShade = exp(-inset / max(softWidth * 1.5, 2.5)) * (0.05 + 0.26 * darkMix);
      let trough = smoothstep(0.9, 1.8, inset) * (1.0 - smoothstep(1.8, 3.6, inset));
      let edgeDark = exp(-inset / 1.0) * (0.05 + 0.22 * darkMix);
      color *= 1.0 - innerShade - trough * (0.08 + 0.12 * darkMix) - edgeDark;
      let rim = 0.14 + 0.86 * lightMix;
      let hair = exp(-abs(inset - 0.8) / 0.55) * rim;
      let bloom = exp(-inset / softWidth) * (0.1 + 0.5 * lightMix);
      let inner = exp(-abs(inset - 2.4) / 0.9) * (0.05 + 0.22 * lightMix);
      let spec = clamp((hair * 0.95 + bloom * 0.55 + inner) * specStrength, 0.0, 1.0);
      var specColor = mix(vec3f(1.0), vec3f(0.82, 0.94, 1.0), 0.16);
      specColor = mix(specColor, params.tint.rgb, params.tint.a * 0.18);
      color = mix(color, specColor, spec);
    }
  } else if (edgeFactor <= 0.0) {
    color = mix(sampleBlurred(center).rgb, params.tint.rgb, params.tint.a * 0.8);
  } else {
    let normal = normalAt(point);
    let normalLen = length(normal);
    let nnStudio = select(vec2f(0.0, -1.0), normal / normalLen, normalLen > 0.000001);
    // Screen UVs in WebGPU increase downwards. Glare still uses the optical
    // normal in the original reference coordinate system.
    let peak = min(0.5 * paneH, 60.0) * (params.refraction.z / 1.4) * (params.refraction.y / 0.05);
    let offset = -nnStudio * peak * edgeFactor * params.info.x *
      vec2f(1.0 / params.viewport.x, -1.0 / params.viewport.y);
    let edgeHeight = select(0.0, clamp(depth / band, 0.0, 1.0), band > 0.0);
    let gate = smoothstep(0.6, 1.0, rimT);
    let blurredPixel = dispersed(center, offset, select(edgeHeight, 1.0, params.flags.x > 0.5), gate);
    color = mix(blurredPixel, params.tint.rgb, params.tint.a * 0.8);
    let luma = dot(color, vec3f(0.299, 0.587, 0.114));
    let lobe = pow(abs(nnStudio.y), 2.0 + params.fresnel.y * 4.0);
    let inset = max(depth - 1.0, 0.0);
    let tail = max(params.fresnel.x * 0.27, 1.0);
    let rimLight = lobe * (0.7 * exp(-inset / (tail * 0.19)) + 0.3 * exp(-inset / tail));
    color += vec3f(1.0) * rimLight * params.fresnel.z * pow(clamp(1.0 - luma, 0.0, 1.0), 0.3);
    let hair = smoothstep(1.2, 0.0, depth) * (1.0 - abs(nnStudio.y));
    color = max(color - vec3f(1.0) * hair * params.fresnel.z * 0.6, vec3f(0.0));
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
  let base = sampleSource(uv);
  color = mix(base.rgb, color, coverage * params.info.y);
  return vec4f(color, 1.0);
}
`)
