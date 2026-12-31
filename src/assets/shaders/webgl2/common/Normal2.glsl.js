export default () => /* glsl */ `

#if !defined (X3D_NORMALS) && (defined (X3D_GEOMETRY_2D) || defined (X3D_GEOMETRY_3D))
// Generate flat normals for 2D and 3D geometry.
vec3
generateFlatNormal (const in vec3 vertex)
{
   vec3 dFdxPos = dFdx (vertex);
   vec3 dFdyPos = dFdy (vertex);

   return normalize (cross (dFdxPos, dFdyPos));
}

void
generateFlatNormals ()
{
   normal = generateFlatNormal (vertex);

   #if defined (X3D_TEXTURE) || defined (X3D_MATERIAL_TEXTURES)
      localNormal = generateFlatNormal (localVertex);
   #endif
}
#endif

#if defined (X3D_LIGHTING) || defined (X3D_USE_IBL) || defined (X3D_ANISOTROPY_MATERIAL_EXT) || defined (X3D_CLEARCOAT_MATERIAL_EXT)
struct NormalInfo
{
   vec3 ng;
   vec3 ntex;
   vec3 n;
   vec3 t;
   vec3 b;
};

#if defined (X3D_NORMAL_TEXTURE)
   uniform x3d_NormalTextureParameters x3d_NormalTexture;
#endif

// Tangent frame around ng for meshes without tangents, from the directions of
// dP/du and dP/dv. glTF's v axis runs down the image while normal maps store +y up
// it, so the bitangent follows -dP/dv; mirrored UVs flip it. When the UVs give no
// usable tangent, any frame around ng is as good as another.
void
getDerivativeTangentFrame (const in vec3 ng, const in vec3 dPdu, const in vec3 dPdv, out vec3 t, out vec3 b)
{
   t = dPdu - ng * dot (ng, dPdu);

   if (dot (t, t) <= 1e-6 * dot (dPdu, dPdu))
      t = cross (ng, abs (ng .x) < 0.9 ? vec3 (1.0, 0.0, 0.0) : vec3 (0.0, 1.0, 0.0));

   t = normalize (t);
   b = cross (ng, t);

   if (dot (b, dPdv) > 0.0)
      b = -b;
}

// Directions of dP/du and dP/dv from screen-space derivatives. Their lengths keep their
// ratio but not their scale, since dividing by the determinant of the UV derivatives is
// reduced to taking its sign.
void
getUVDirections (const in vec2 uv, out vec3 dPdu, out vec3 dPdv)
{
   vec2 uv_dx = dFdx (uv);
   vec2 uv_dy = dFdy (uv);

   vec3 pos_dx = dFdx (vertex);
   vec3 pos_dy = dFdy (vertex);

   float uvSign = sign (uv_dx .s * uv_dy .t - uv_dy .s * uv_dx .t);

   dPdu = (uv_dy .t * pos_dx - uv_dx .t * pos_dy) * uvSign;
   dPdv = (uv_dx .s * pos_dy - uv_dy .s * pos_dx) * uvSign;
}

// Tangent frame for decoding a normal map sampled at uv. uvTransform is the texture's
// KHR_texture_transform matrix, so every normal map gets a frame that follows its own UVs.
mat3
getTangentFrame (const in vec2 uv, const in vec2 tangentUV, const in bool uvDiffers)
{
   mat3 tbn;

   #if defined (X3D_NORMALS) && defined (X3D_TANGENTS)
      // MikkTSpace, which glTF prescribes for tangents, requires normal maps to be
      // decoded with the interpolated basis as it is, without normalizing each vector:
      // normalize(ntex.x * T + ntex.y * B + ntex.z * N). Baking tools encode against
      // exactly that, and normalizing the vectors separately skews the result wherever
      // vertex normals diverge across a face, such as on smooth-shaded edges.
      tbn = TBN;

      bool isMirrored = false;

      #if defined (X3D_GEOMETRY_2D) || defined (X3D_GEOMETRY_3D)
      if (uvDiffers)
      {
         // Within the triangle, T stands for the direction of tangentUV's dP/du and B for
         // the one perpendicular to it, towards -dP/dv. Turn T to uv's dP/du by measuring
         // that along both.
         vec3 dPdu, dPdv, tangentDPdu, tangentDPdv;

         getUVDirections (uv, dPdu, dPdv);
         getUVDirections (tangentUV, tangentDPdu, tangentDPdv);

         // Normalize before multiplying further, as the products underflow on small models.
         if (dot (dPdu, dPdu) > 0.0 && dot (tangentDPdu, tangentDPdu) > 0.0)
         {
            vec3 uDirection    = normalize (dPdu);
            vec3 along         = normalize (tangentDPdu);
            vec3 perpendicular = normalize (along * dot (along, tangentDPdv) - tangentDPdv);

            tbn [0] = dot (uDirection, along) * TBN [0] + dot (uDirection, perpendicular) * TBN [1];

            vec3 surfaceNormal = cross (perpendicular, along);

            isMirrored = dot (cross (uDirection, normalize (dPdv)), surfaceNormal) < 0.0;
         }
      }
      #endif

      // MikkTSpace leaves open whether the bitangent is computed per vertex or per pixel,
      // but baker and renderer must agree. Compute it per pixel, as Blender does. The
      // interpolated per-vertex bitangent only supplies the handedness, which mirrored
      // UVs flip.
      tbn [1] = cross (tbn [2], tbn [0]);

      if ((dot (cross (TBN [2], TBN [0]), TBN [1]) < 0.0) != isMirrored)
         tbn [1] = -tbn [1];
   #else
      // Normals are either present as vertex attributes or approximated.
      #if defined (X3D_NORMALS)
         tbn [2] = normalize (normal);
      #else
         tbn [2] = normalize (cross (dFdx (vertex), dFdy (vertex)));
      #endif

      #if defined (X3D_PHYSICAL_MATERIAL)
         vec3 dPdu, dPdv;

         getUVDirections (uv, dPdu, dPdv);

         // PySide6 has an Angle bug and we must specify vec3 output parameter:
         vec3 t;
         vec3 b;

         getDerivativeTangentFrame (tbn [2], dPdu, dPdv, t, b);

         tbn [0] = t;
         tbn [1] = b;
      #endif
   #endif

   #if defined (X3D_GEOMETRY_2D) || defined (X3D_GEOMETRY_3D)
   // For a back-facing surface, the tangential basis vectors are negated.
   if (frontFacing == false)
      tbn = -tbn;
   #endif

   return tbn;
}

NormalInfo
getNormalInfo (const in float normalScale)
{
   #if defined (X3D_NORMAL_TEXTURE)
      vec3 UV = getTexCoord (x3d_NormalTexture .textureTransformMapping, x3d_NormalTexture .textureCoordinateMapping);

      #if defined (X3D_NORMAL_TEXTURE_FLIP_Y)
         // Flip Y if needed. Must be done after.
         UV .y = 1.0 - UV .y;
      #endif
   #else
      vec3 UV = vertex;
   #endif

   #if defined (X3D_NORMAL_TEXTURE)
      vec3 texCoord = getRawTexCoord (x3d_NormalTexture .textureCoordinateMapping);
      mat3 tbn      = getTangentFrame (UV .st, texCoord .st, true);
   #else
      mat3 tbn = getTangentFrame (UV .st, UV .st, false);
   #endif

   vec3 ng = normalize (tbn [2]);

   // Compute normals:
   NormalInfo info;

   info .ng = ng;

   #if defined (X3D_NORMAL_TEXTURE)
      #if defined (X3D_NORMAL_TEXTURE_2D)
         vec3 ntex = texture (x3d_NormalTexture .texture2D, UV .st) .rgb;
      #elif defined (X3D_NORMAL_TEXTURE_3D)
         vec3 ntex = texture (x3d_NormalTexture .texture3D, UV) .rgb;
      #elif defined (X3D_NORMAL_TEXTURE_CUBE)
         vec3 ntex = texture (x3d_NormalTexture .textureCube, UV) .rgb;
      #endif

      // Convert from [0, 1] to [-1, 1] range.
      // Scale by normalScale.
      // The normal texture is expected to be in tangent space.
      ntex  = ntex * 2.0 - vec3 (1.0);
      ntex *= vec3 (vec2 (normalScale), 1.0);
      ntex  = normalize (ntex);

      info .ntex = ntex;
      info .n    = normalize (tbn * info .ntex);
   #else
      info .n = ng;
   #endif

   info .t = normalize (tbn [0]);
   info .b = normalize (tbn [1]);

   return info;
}
#endif

#if defined (X3D_LIGHTING)
vec3
getNormalVector (const in float normalScale)
{
   return getNormalInfo (normalScale) .n;
}
#endif
`;
