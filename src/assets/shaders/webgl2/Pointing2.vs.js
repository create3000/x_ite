export default () => /* glsl */ `#version 300 es

precision highp int;
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
precision highp samplerCube;
precision highp sampler2DArray;

uniform mat4 x3d_ProjectionMatrix;
uniform mat4 x3d_ModelViewMatrix;

#if defined (X3D_MORPH_TARGETS) || defined (X3D_SKINNING)
   in int x3d_CoordIndex;
#else
   int x3d_CoordIndex = 0;
#endif

in vec4 x3d_Vertex;

#if defined (X3D_NORMALS)
   in vec3 x3d_Normal;
#else
   const vec3 x3d_Normal = vec3 (0.0, 0.0, 1.0);
#endif

#if !defined (X3D_GEOMETRY_0D) && !defined (X3D_GEOMETRY_1D)
   in vec4 x3d_TexCoord0;
#endif

#if defined (X3D_GEOMETRY_1D)
   uniform ivec4 x3d_Viewport;

   #if defined (X3D_STYLE_PROPERTIES)
      in int x3d_LineID;
      uniform sampler2D x3d_LengthSoFar;
   #endif

   #if defined (X3D_MORPH_TARGETS) || defined (X3D_SKINNING)
      in int x3d_OtherCoordIndex;
   #else
      int x3d_OtherCoordIndex = 0;
   #endif

   in vec4  x3d_OtherVertex;
   in float x3d_NormalSign;
#endif

out vec3 vertex;
out vec3 normal;

#if !defined (X3D_GEOMETRY_0D) && !defined (X3D_GEOMETRY_1D)
   out vec4 texCoord0;
#endif

#if defined (X3D_GEOMETRY_1D) && defined (X3D_STYLE_PROPERTIES)
   flat out float lengthSoFar;
   flat out vec2  startPoint;
   out vec2       midPoint;
#endif

#include <Utils>
#include <Morph>
#include <Skin>
#include <Instancing>
#include <PointSize>
#include <Lines>

void
main ()
{
   getSkinMatrices (x3d_CoordIndex);

   vec4 tVertex = x3d_Vertex;
   vec3 tNormal = x3d_Normal;

   tNormal = getTargetNormal (x3d_CoordIndex, tNormal);
   tNormal = getSkinNormal (tNormal);
   tNormal = getInstanceNormal (tNormal);

   tVertex = getTargetVertex (x3d_CoordIndex, tVertex);
   tVertex = getSkinVertex (x3d_CoordIndex, tVertex);
   tVertex = getInstanceVertex (tVertex);
   tVertex = x3d_ModelViewMatrix * tVertex;

   vertex = tVertex .xyz;
   normal = tNormal;

   #if defined (X3D_GEOMETRY_0D) && defined (X3D_STYLE_PROPERTIES)
      gl_PointSize = pointSize = max (getPointSize (tVertex .xyz), 2.0);
   #else
      gl_PointSize = 2.0;
   #endif

   #if !defined (X3D_GEOMETRY_0D) && !defined (X3D_GEOMETRY_1D)
      texCoord0 = x3d_TexCoord0;
   #endif

   tVertex = x3d_ProjectionMatrix * tVertex;

   #if defined (X3D_GEOMETRY_1D)
      vec4 tOtherVertex = getOtherVertex (x3d_OtherVertex, x3d_OtherCoordIndex);

      #if defined (X3D_STYLE_PROPERTIES)
         lengthSoFar = texelFetch (x3d_LengthSoFar, x3d_LineID, 0) .r;
         startPoint  = (tOtherVertex .xy / (2.0 * tOtherVertex .w) + 0.5) * vec2 (x3d_Viewport .zw);
         midPoint    = startPoint;
      #endif

      tVertex = getLineVertex (tVertex, tOtherVertex);
   #endif

   gl_Position = tVertex;
}
`;
