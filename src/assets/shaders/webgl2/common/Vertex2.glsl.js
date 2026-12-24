import { maxTexCoords } from "../../../../x_ite/Browser/Texturing/TexturingConfiguration.js";

export default () => /* glsl */ `
// Uniforms

uniform mat4 x3d_ProjectionMatrix;
uniform mat4 x3d_ModelViewMatrix;

#if defined (X3D_XR_SESSION)
   uniform mat4 x3d_EyeMatrix;
#endif

// Attributes

#if defined (X3D_MORPH_TARGETS) || defined (X3D_SKINNING)
   in uint x3d_CoordIndex;
#else
   uint x3d_CoordIndex = 0u;
#endif

#if defined (X3D_GEOMETRY_1D) && defined (X3D_STYLE_PROPERTIES)
   in float x3d_LengthSoFar;
#endif

#if defined (X3D_COLOR_MATERIAL)
   in vec4 x3d_Color;
#endif

#if !defined (X3D_GEOMETRY_0D) && !defined (X3D_GEOMETRY_1D)
   #if defined (X3D_TEXTURE) || defined (X3D_MATERIAL_TEXTURES)
      ${Array .from ({ length: maxTexCoords }, (_, i) => /* glsl */ `

      #if X3D_NUM_TEXTURE_COORDINATES > ${i}
         in vec4 x3d_TexCoord${i};
      #endif

      `) .join ("\n")}
   #endif
#endif

in vec4 x3d_Vertex;

#if defined (X3D_GEOMETRY_1D)
   uniform ivec4 x3d_Viewport;

   #if defined (X3D_MORPH_TARGETS) || defined (X3D_SKINNING)
      in uint x3d_OtherCoordIndex;
   #else
      uint x3d_OtherCoordIndex = 0u;
   #endif

   in vec4  x3d_OtherVertex;
   in float x3d_Sign;
#endif

// Varyings

#if defined (X3D_COLOR_MATERIAL)
   out vec4 color;
#endif

#if !defined (X3D_GEOMETRY_0D) && !defined (X3D_GEOMETRY_1D)
   #if defined (X3D_TEXTURE) || defined (X3D_MATERIAL_TEXTURES)
      ${Array .from ({ length: maxTexCoords }, (_, i) => /* glsl */ `

      #if X3D_NUM_TEXTURE_COORDINATES > ${i}
         out vec4 texCoord${i};
      #endif

      `) .join ("\n")}
   #endif
#endif

#if defined (X3D_NORMALS)
   uniform mat3 x3d_NormalMatrix;

   in  vec3 x3d_Normal;
   out vec3 normal;

   #if defined (X3D_TEXTURE) || defined (X3D_MATERIAL_TEXTURES)
      out vec3 localNormal;
   #endif

   #if defined (X3D_TANGENTS)
      in vec4 x3d_Tangent;
      out mat3 TBN;
   #else
      vec4 x3d_Tangent;
   #endif
#endif

#if defined (X3D_GEOMETRY_1D) && defined (X3D_STYLE_PROPERTIES)
   flat out float lengthSoFar;
   flat out vec2  startPoint;
   out vec2       midPoint;
#endif

out vec3 vertex;

#if defined (X3D_TEXTURE) || defined (X3D_MATERIAL_TEXTURES)
   out vec3 localVertex;
#endif

// Main

#include <Utils>
#include <Morph>
#include <Skin>
#include <Instancing>
#include <PointSize>
#include <Fog>
#include <Logarithmic>

#if defined (X3D_GEOMETRY_1D)

uniform x3d_LinePropertiesParameters x3d_LineProperties;

vec4
getOtherVertex (in vec4 tVertex, const in uint coordIndex)
{
   // tVertex = getMorphVertex (tVertex);
   tVertex = getSkinVertex (coordIndex, tVertex);
   tVertex = getInstanceVertex (tVertex);
   tVertex = x3d_ModelViewMatrix * tVertex;

   #if defined (X3D_XR_SESSION)
      tVertex = x3d_EyeMatrix * tVertex;
   #endif

   tVertex = x3d_ProjectionMatrix * tVertex;

   return tVertex;
}

vec4
getLineVertex (in vec4 tVertex, const in vec4 tOtherVertex)
{
   vec2 lv = tVertex .xy      / tVertex .w;
   vec2 lo = tOtherVertex .xy / tOtherVertex .w;

   vec2 direction = normalize (lo - lv);
   vec2 lNormal   = vec2 (-direction .y, direction .x);

   float linewidthScaleFactor = x3d_LineProperties .linewidthScaleFactor;

   tVertex .xy += lNormal * x3d_Sign * linewidthScaleFactor / vec2 (x3d_Viewport .zw) * tVertex .w;

   return tVertex;
}
#endif


void
main ()
{
   vec4 tVertex = x3d_Vertex;

   #if defined (X3D_NORMALS)
      vec3 tNormal  = x3d_Normal;
      vec3 tTangent = x3d_Tangent .xyz;

      #if defined (X3D_TANGENTS)
         tTangent = getTargetTangent (tTangent);
         tTangent = getSkinTangent (x3d_CoordIndex, tTangent);
         tTangent = getInstanceTangent (tTangent);
      #endif

      tNormal = getTargetNormal (tNormal);
      tNormal = getSkinNormal (x3d_CoordIndex, tNormal);
      tNormal = getInstanceNormal (tNormal);

      tVertex = getTargetVertex (tVertex);
      tVertex = getSkinVertex (x3d_CoordIndex, tVertex);
      tVertex = getInstanceVertex (tVertex);
   #else
      tVertex = getTargetVertex (tVertex);
      tVertex = getSkinVertex (x3d_CoordIndex, tVertex);
      tVertex = getInstanceVertex (tVertex);
   #endif

   #if defined (X3D_TEXTURE) || defined (X3D_MATERIAL_TEXTURES)
      localVertex = tVertex .xyz;
   #endif

   tVertex = x3d_ModelViewMatrix * tVertex;

   #if defined (X3D_XR_SESSION)
      tVertex = x3d_EyeMatrix * tVertex;
   #endif

   vertex = tVertex .xyz;

   #if defined (X3D_GEOMETRY_0D) && defined (X3D_STYLE_PROPERTIES)
      gl_PointSize = pointSize = getInstancePointSize (getPointSize (vertex));
   #else
      gl_PointSize = 1.0;
   #endif

   #if defined (X3D_FOG) && defined (X3D_FOG_COORDS)
      fog ();
   #endif

   #if defined (X3D_COLOR_MATERIAL)
      color = clamp (getTargetColor (x3d_Color), vec4 (0.0), vec4 (1.0));
   #endif

   #if !defined (X3D_GEOMETRY_0D) && !defined (X3D_GEOMETRY_1D)
      #if defined (X3D_TEXTURE) || defined (X3D_MATERIAL_TEXTURES)
         ${Array .from ({ length: maxTexCoords }, (_, i) => /* glsl */ `

         #if X3D_NUM_TEXTURE_COORDINATES > ${i}
            texCoord${i} = getTargetTexCoord${i} (x3d_TexCoord${i});
            texCoord${i} = getInstanceTexCoord (texCoord${i}, gl_VertexID % 6);
         #endif

         `) .join ("\n")}
      #endif
   #endif

   #if defined (X3D_NORMALS)
      normal = normalize (x3d_NormalMatrix * tNormal);

      #if defined (X3D_TEXTURE) || defined (X3D_MATERIAL_TEXTURES)
         localNormal = tNormal;
      #endif

      #if defined (X3D_TANGENTS)
         vec3 tangent   = normalize (mat3 (x3d_ModelViewMatrix) * tTangent);
         vec3 bitangent = normalize (cross (normal, tangent) * x3d_Tangent .w);

         TBN = mat3 (tangent, bitangent, normal);
      #endif
   #endif

   tVertex = x3d_ProjectionMatrix * tVertex;

   #if defined (X3D_GEOMETRY_1D)
      vec4 tOtherVertex = getOtherVertex (x3d_OtherVertex, x3d_OtherCoordIndex);

      #if defined (X3D_STYLE_PROPERTIES)
         lengthSoFar = x3d_LengthSoFar;
         startPoint  = (tOtherVertex .xy / (2.0 * tOtherVertex .w) + 0.5) * vec2 (x3d_Viewport .zw);
         midPoint    = startPoint;
      #endif

      tVertex = getLineVertex (tVertex, tOtherVertex);
   #endif

   gl_Position = tVertex;

   #if defined (X3D_LOGARITHMIC_DEPTH_BUFFER)
      logarithmic (gl_Position);
   #endif
}
`;
