const shadow = /* glsl */ `
  float ringSunlight(vec3 offset, vec3 sunward, float radius) {
    vec3 ray = normalize(sunward);
    float along = dot(offset, ray);
    float miss = length(offset - ray * along) / radius;
    return along < 0.0 ? mix(0.19, 1.0, smoothstep(0.97, 1.02, miss)) : 1.0;
  }
`;

export const surfaceEffectVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 radial;
  varying vec3 center;
  varying vec2 uvPoint;
  void main() {
    uvPoint = uv;
    radial = mat3(modelMatrix) * position;
    center = modelMatrix[3].xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

export const atmosphereFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunPosition;
  uniform vec3 tint;
  varying vec3 radial;
  varying vec3 center;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 normal = normalize(radial);
    vec3 view = normalize(cameraPosition - center - radial);
    float rim = pow(max(1.0 - abs(dot(normal, view)), 0.001), 3.5);
    float daylight = smoothstep(-0.09, 0.62, dot(normal, normalize(sunPosition - center)));
    gl_FragColor = vec4(tint, 0.32 * rim * daylight);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const ringFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunPosition;
  uniform float radius;
  uniform float saturn;
  varying vec3 radial;
  varying vec3 center;
  varying vec2 uvPoint;
  ${shadow}
  void main() {
    #include <logdepthbuf_fragment>
    float r = length(uvPoint - 0.5) * 2.0;
    float cassini = smoothstep(0.848, 0.856, r) * (1.0 - smoothstep(0.874, 0.883, r));
    float bands = 0.82 + 0.10 * sin(r * 148.0) + 0.08 * sin(r * 231.0);
    float density = mix(0.19, 0.80, smoothstep(0.62, 0.72, r))
      * mix(1.0, 0.64, smoothstep(0.86, 0.90, r));
    vec3 ice = mix(vec3(0.67, 0.57, 0.47), vec3(0.92, 0.85, 0.73), smoothstep(0.70, 0.81, r));
    vec3 tint = mix(vec3(0.35, 0.56, 0.60), ice, saturn);
    float sunlight = ringSunlight(radial, sunPosition - center, radius);
    gl_FragColor = vec4(tint * sunlight, bands * mix(0.30, density * (1.0 - cassini * 0.96), saturn));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Archive models may include the rings in the same mesh as the globe.
export function addArchiveRingShadow(material, sunPosition, bodyCenter, radius) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      ringSun: { value: sunPosition }, ringCenter: { value: bodyCenter }, ringRadius: { value: radius },
    });
    shader.vertexShader = 'varying vec3 ringWorld;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nringWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = 'varying vec3 ringWorld; uniform vec3 ringSun, ringCenter; uniform float ringRadius;\n'
      + shadow + shader.fragmentShader.replace('#include <tonemapping_fragment>', `
        vec3 ringOffset = ringWorld - ringCenter;
        if (length(ringOffset) > 1.045 * ringRadius) {
          gl_FragColor.rgb *= ringSunlight(ringOffset, ringSun - ringCenter, ringRadius);
        }
        #include <tonemapping_fragment>
      `);
  };
}
