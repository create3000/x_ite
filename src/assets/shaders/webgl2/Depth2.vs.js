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

void
main ()
{
   vec4 tVertex = x3d_Vertex;

   #if defined (X3D_NORMALS)
      vec3 tNormal = x3d_Normal;

      tNormal = getTargetNormal (tNormal);

      tVertex = getTargetVertex (tVertex);
      tVertex = getSkinVertex (x3d_CoordIndex, tVertex);
      tVertex = getInstanceVertex (tVertex);

      tNormal = getSkinNormal (x3d_CoordIndex, tNormal);
      tNormal = getInstanceNormal (tNormal);
   #else
      tVertex = getTargetVertex (tVertex);
      tVertex = getSkinVertex (x3d_CoordIndex, tVertex);
      tVertex = getInstanceVertex (tVertex);
   #endif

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

   gl_Position = x3d_ProjectionMatrix * tVertex;
}
`;
