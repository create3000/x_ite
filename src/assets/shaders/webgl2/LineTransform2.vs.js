export default () => /* glsl */ `#version 300 es

precision highp int;
precision highp float;

#if defined (X3D_PASS_0)

in float x3d_LengthSoFar;

in uint  x3d_CoordIndex0;
in float x3d_FogDepth0;
in vec4  x3d_Color0;
in vec4  x3d_Vertex0;

in uint  x3d_CoordIndex1;
in float x3d_FogDepth1;
in vec4  x3d_Color1;
in vec4  x3d_Vertex1;

// Registered in X3DShapeContext, 3 * 17 = 51 floats.
// Minimum 64 interleaved floats supported.
flat out uint coordIndex0;
flat out uint otherCoordIndex0;
out float lengthSoFar0;
out float fogDepth0;
out vec4  color0;
out vec4  vertex0;
out vec4  otherVertex0;
out float normalSign0;

flat out uint coordIndex1;
flat out uint otherCoordIndex1;
out float lengthSoFar1;
out float fogDepth1;
out vec4  color1;
out vec4  vertex1;
out vec4  otherVertex1;
out float normalSign1;

flat out uint coordIndex2;
flat out uint otherCoordIndex2;
out float lengthSoFar2;
out float fogDepth2;
out vec4  color2;
out vec4  vertex2;
out vec4  otherVertex2;
out float normalSign2;

void
main ()
{
   // 0,4 --- 3
   // |  \    |
   // 0   \   1 line points
   // |    \  |
   // 1 --- 2,5

   if (gl_InstanceID % 2 == 0)
   {
      coordIndex0      = x3d_CoordIndex0;
      otherCoordIndex0 = x3d_CoordIndex1;
      lengthSoFar0     = x3d_LengthSoFar;
      fogDepth0        = x3d_FogDepth0;
      color0           = x3d_Color0;
      vertex0          = x3d_Vertex0;
      otherVertex0     = x3d_Vertex1;
      normalSign0      = 1.0;

      coordIndex1      = x3d_CoordIndex1;
      otherCoordIndex1 = x3d_CoordIndex0;
      lengthSoFar1     = x3d_LengthSoFar;
      fogDepth1        = x3d_FogDepth1;
      color1           = x3d_Color1;
      vertex1          = x3d_Vertex1;
      otherVertex1     = x3d_Vertex0;
      normalSign1            = 1.0;

      coordIndex2      = x3d_CoordIndex1;
      otherCoordIndex2 = x3d_CoordIndex0;
      lengthSoFar2     = x3d_LengthSoFar;
      fogDepth2        = x3d_FogDepth1;
      color2           = x3d_Color1;
      vertex2          = x3d_Vertex1;
      otherVertex2     = x3d_Vertex0;
      normalSign2      = -1.0;
   }
   else
   {
      coordIndex0      = x3d_CoordIndex0;
      otherCoordIndex0 = x3d_CoordIndex1;
      lengthSoFar0     = x3d_LengthSoFar;
      fogDepth0        = x3d_FogDepth0;
      color0           = x3d_Color0;
      vertex0          = x3d_Vertex0;
      otherVertex0     = x3d_Vertex1;
      normalSign0      = 1.0;

      coordIndex1      = x3d_CoordIndex0;
      otherCoordIndex1 = x3d_CoordIndex1;
      lengthSoFar1     = x3d_LengthSoFar;
      fogDepth1        = x3d_FogDepth0;
      color1           = x3d_Color0;
      vertex1          = x3d_Vertex0;
      otherVertex1     = x3d_Vertex1;
      normalSign1      = -1.0;

      coordIndex2      = x3d_CoordIndex1;
      otherCoordIndex2 = x3d_CoordIndex0;
      lengthSoFar2     = x3d_LengthSoFar;
      fogDepth2        = x3d_FogDepth1;
      color2           = x3d_Color1;
      vertex2          = x3d_Vertex1;
      otherVertex2     = x3d_Vertex0;
      normalSign2      = 1.0;
   }
}
#endif

#if defined (X3D_PASS_1)

#if defined (X3D_INSTANCING)
   in mat4 x3d_InstanceMatrix;
#endif

// Registered in X3DShapeContext, 3 * 16 = 48 floats.
// Minimum 64 interleaved floats supported.
out mat4 instanceMatrix0;
out mat4 instanceMatrix1;
out mat4 instanceMatrix2;

void
main ()
{
   instanceMatrix0 = x3d_InstanceMatrix;
   instanceMatrix1 = x3d_InstanceMatrix;
   instanceMatrix2 = x3d_InstanceMatrix;
}
#endif

#if defined (X3D_PASS_2)

#if defined (X3D_INSTANCING)
   in mat3 x3d_InstanceNormalMatrix;
   in vec3 x3d_Normal0;
   in vec3 x3d_Normal1;
   in vec4 x3d_Tangent0;
   in vec4 x3d_Tangent1;
#endif

// Registered in X3DShapeContext, 3 * (9 + 4 + 3) = 48 floats.
// Minimum 64 interleaved floats supported.
out mat3 instanceNormalMatrix0;
out vec4 tangent0;
out vec3 normal0;
out mat3 instanceNormalMatrix1;
out vec4 tangent1;
out vec3 normal1;
out mat3 instanceNormalMatrix2;
out vec4 tangent2;
out vec3 normal2;

void
main ()
{
   if (gl_InstanceID % 2 == 0)
   {
      instanceNormalMatrix0 = x3d_InstanceNormalMatrix;
      tangent0              = x3d_Tangent0;
      normal0               = x3d_Normal0;
      instanceNormalMatrix1 = x3d_InstanceNormalMatrix;
      tangent1              = x3d_Tangent0;
      normal1               = x3d_Normal0;
      instanceNormalMatrix2 = x3d_InstanceNormalMatrix;
      tangent2              = x3d_Tangent1;
      normal2               = x3d_Normal1;
   }
   else
   {
      instanceNormalMatrix0 = x3d_InstanceNormalMatrix;
      tangent0              = x3d_Tangent0;
      normal0               = x3d_Normal0;
      instanceNormalMatrix1 = x3d_InstanceNormalMatrix;
      tangent1              = x3d_Tangent1;
      normal1               = x3d_Normal1;
      instanceNormalMatrix2 = x3d_InstanceNormalMatrix;
      tangent2              = x3d_Tangent1;
      normal2               = x3d_Normal1;
   }
}
#endif
`;
