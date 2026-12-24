export default () => /* glsl */ `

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
`;
