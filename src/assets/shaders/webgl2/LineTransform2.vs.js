export default () => /* glsl */ `#version 300 es

precision highp int;
precision highp float;

#if defined (X3D_PASS_1)

in uint  x3d_CoordIndex0;
in float x3d_FogDepth0;
in vec4  x3d_Color0;
in vec4  x3d_Vertex0;

in uint  x3d_CoordIndex1;
in float x3d_FogDepth1;
in vec4  x3d_Color1;
in vec4  x3d_Vertex1;

in float x3d_LengthSoFar;

// Registered in X3DShapeContext, 3 * 18 = 54 floats.
// Minimum 64 interleaved floats supported.
flat out int lineID0;
flat out uint coordIndex0;
flat out uint otherCoordIndex0;
out float fogDepth0;
out vec4  color0;
out vec4  vertex0;
out vec4  otherVertex0;
out float normalSign0;
out float lengthSoFar0;

flat out int lineID1;
flat out uint coordIndex1;
flat out uint otherCoordIndex1;
out float fogDepth1;
out vec4  color1;
out vec4  vertex1;
out vec4  otherVertex1;
out float normalSign1;
out float lengthSoFar1;

flat out int lineID2;
flat out uint coordIndex2;
flat out uint otherCoordIndex2;
out float fogDepth2;
out vec4  color2;
out vec4  vertex2;
out vec4  otherVertex2;
out float normalSign2;
out float lengthSoFar2;

void
main ()
{
   // 0,4 --- 3
   // |  \    |
   // 0   \   1 line points
   // |    \  |
   // 1 --- 2,5

   lineID0 = gl_VertexID;
   lineID1 = gl_VertexID;
   lineID2 = gl_VertexID;

   if (gl_InstanceID == 0)
   {
      coordIndex0      = x3d_CoordIndex0;
      otherCoordIndex0 = x3d_CoordIndex1;
      fogDepth0        = x3d_FogDepth0;
      color0           = x3d_Color0;
      vertex0          = x3d_Vertex0;
      otherVertex0     = x3d_Vertex1;
      normalSign0      = 1.0;
      lengthSoFar0     = x3d_LengthSoFar;

      coordIndex1      = x3d_CoordIndex1;
      otherCoordIndex1 = x3d_CoordIndex0;
      fogDepth1        = x3d_FogDepth1;
      color1           = x3d_Color1;
      vertex1          = x3d_Vertex1;
      otherVertex1     = x3d_Vertex0;
      normalSign1      = 1.0;
      lengthSoFar1     = x3d_LengthSoFar;

      coordIndex2      = x3d_CoordIndex1;
      otherCoordIndex2 = x3d_CoordIndex0;
      fogDepth2        = x3d_FogDepth1;
      color2           = x3d_Color1;
      vertex2          = x3d_Vertex1;
      otherVertex2     = x3d_Vertex0;
      normalSign2      = -1.0;
      lengthSoFar2     = x3d_LengthSoFar;
   }
   else
   {
      coordIndex0      = x3d_CoordIndex0;
      otherCoordIndex0 = x3d_CoordIndex1;
      fogDepth0        = x3d_FogDepth0;
      color0           = x3d_Color0;
      vertex0          = x3d_Vertex0;
      otherVertex0     = x3d_Vertex1;
      normalSign0      = 1.0;
      lengthSoFar0     = x3d_LengthSoFar;

      coordIndex1      = x3d_CoordIndex0;
      otherCoordIndex1 = x3d_CoordIndex1;
      fogDepth1        = x3d_FogDepth0;
      color1           = x3d_Color0;
      vertex1          = x3d_Vertex0;
      otherVertex1     = x3d_Vertex1;
      normalSign1      = -1.0;
      lengthSoFar1     = x3d_LengthSoFar;

      coordIndex2      = x3d_CoordIndex1;
      otherCoordIndex2 = x3d_CoordIndex0;
      fogDepth2        = x3d_FogDepth1;
      color2           = x3d_Color1;
      vertex2          = x3d_Vertex1;
      otherVertex2     = x3d_Vertex0;
      normalSign2      = 1.0;
      lengthSoFar2     = x3d_LengthSoFar;
   }
}
#endif

#if defined (X3D_PASS_2)

in vec3 x3d_Normal0;
in vec3 x3d_Normal1;
in vec4 x3d_Tangent0;
in vec4 x3d_Tangent1;

// Registered in X3DShapeContext, 3 * (4 + 3) = 21 floats.
// Minimum 64 interleaved floats supported.
out vec4 tangent0;
out vec3 normal0;

out vec4 tangent1;
out vec3 normal1;

out vec4 tangent2;
out vec3 normal2;

void
main ()
{
   if (gl_InstanceID == 0)
   {
      tangent0 = x3d_Tangent0;
      normal0  = x3d_Normal0;
      tangent1 = x3d_Tangent0;
      normal1  = x3d_Normal0;
      tangent2 = x3d_Tangent1;
      normal2  = x3d_Normal1;
   }
   else
   {
      tangent0 = x3d_Tangent0;
      normal0  = x3d_Normal0;
      tangent1 = x3d_Tangent1;
      normal1  = x3d_Normal1;
      tangent2 = x3d_Tangent1;
      normal2  = x3d_Normal1;
   }
}
#endif
`;
