export default () => /* glsl */ `
#if defined (X3D_SKINNING) || defined (X3D_INSTANCING)
vec4
texelFetch (const in sampler2D _sampler, const in int index, const in int lod)
{
   int   x = textureSize (_sampler, lod) .x;
   ivec2 p = ivec2 (index % x, index / x);
   vec4  t = texelFetch (_sampler, p, lod);

   return t;
}
#endif

#if defined (X3D_MORPH_TARGETS)
vec4
texelFetch (const in sampler2DArray _sampler, const in int index, const in int z, const in int lod)
{
   int   x = textureSize (_sampler, lod) .x;
   ivec3 p = ivec3 (index % x, index / x, z);
   vec4  t = texelFetch (_sampler, p, lod);

   return t;
}
#endif

// Skin2 is only loaded if HAnim component is available.
#if !defined (X3D_SKINNING)

#define getSkinTangent(coordIndex,tangent) (tangent)
#define getSkinNormal(coordIndex,normal) (normal)

vec4
getSkinVertex (const in uint _coordIndex, const in vec4 vertex)
{
   return vertex;
}

vec4
getSkinVertex (const in uint _coordIndex, const in vec4 vertex, const in vec3 normal, const in vec3 tangent)
{
   return vertex;
}
#endif
`;
