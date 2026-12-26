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
   in uint x3d_CoordIndex;
#else
   uint x3d_CoordIndex = 0u;
#endif

#if defined (X3D_GEOMETRY_1D)
   uniform ivec4 x3d_Viewport;

   #if defined (X3D_MORPH_TARGETS) || defined (X3D_SKINNING)
      in uint x3d_OtherCoordIndex;
   #else
      uint x3d_OtherCoordIndex = 0u;
   #endif

   in vec4  x3d_OtherVertex;
   in float x3d_NormalSign;
#endif

in vec4 x3d_Vertex;

#if defined (X3D_CLIP_PLANES)
   out vec3 vertex;
#endif

#if defined (X3D_NORMAL_BUFFER)
   #if defined (X3D_NORMALS)
      in vec3 x3d_Normal;
   #endif

   out vec3 normal;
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

   #if defined (X3D_NORMALS)
      vec3 tNormal = x3d_Normal;

      tNormal = getTargetNormal (x3d_CoordIndex, tNormal);
      tNormal = getSkinNormal (tNormal);
      tNormal = getInstanceNormal (tNormal);
   #endif

   vec4 tVertex = x3d_Vertex;

   tVertex = getTargetVertex (x3d_CoordIndex, tVertex);
   tVertex = getSkinVertex (x3d_CoordIndex, tVertex);
   tVertex = getInstanceVertex (tVertex);
   tVertex = x3d_ModelViewMatrix * tVertex;

   #if defined (X3D_CLIP_PLANES)
      vertex = tVertex .xyz;
   #endif

   #if defined (X3D_NORMALS)
      normal = tNormal;
   #endif

   #if defined (X3D_GEOMETRY_0D) && defined (X3D_STYLE_PROPERTIES)
      gl_PointSize = pointSize = getPointSize (tVertex .xyz);
   #else
      gl_PointSize = 1.0;
   #endif

   tVertex = x3d_ProjectionMatrix * tVertex;

   #if defined (X3D_GEOMETRY_1D)
      vec4 tOtherVertex = getOtherVertex (x3d_OtherVertex, x3d_OtherCoordIndex);

      tVertex = getLineVertex (tVertex, tOtherVertex);
   #endif

   gl_Position = tVertex;
}
`;
