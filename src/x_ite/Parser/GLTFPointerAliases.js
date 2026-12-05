class GLTFPointerAliases
{
   static #aliases = new Map ();

   static addAlias (typeName, field, alias)
   {
      const key = `${typeName}.${alias}`;

      this .#aliases .set (key, field);
   }

   static getAlias (path, node)
   {
      const
         field = path .match (/([^/]+)$/) [1] .replace (/Factor$/, ""),
         key   = `${node .getTypeName ()}.${field}`;

      return this .#aliases .get (key) ?? field;
   }

   static isBaseColor (node, field)
   {
      switch (node .getTypeName ())
      {
         case "PhysicalMaterial":
            return field .getName () === "baseColor";
         case "SpecularGlossinessMaterial":
         case "Material":
            return field .getName () === "diffuseColor";
         case "UnlitMaterial":
            return field .getName () === "emissiveColor";
         default:
            return false;
      }
   }

   static isSpecularColor (node, field)
   {
      switch (node .getTypeName ())
      {
         case "SpecularMaterialExtension":
            return field .getName () === "specularColor";
         default:
            return false;
      }
   }
}

GLTFPointerAliases .addAlias ("IndexedTriangleFanSet",        "solid",                        "doubleSided");
GLTFPointerAliases .addAlias ("IndexedTriangleSet",           "solid",                        "doubleSided");
GLTFPointerAliases .addAlias ("IndexedTriangleStripSet",      "solid",                        "doubleSided");
GLTFPointerAliases .addAlias ("IORMaterialExtension",         "indexOfRefraction",            "ior");
GLTFPointerAliases .addAlias ("IridescenceMaterialExtension", "iridescenceIndexOfRefraction", "iridescenceIor");
GLTFPointerAliases .addAlias ("MetadataFloat",                "value",                        "weights");
GLTFPointerAliases .addAlias ("MetadataInteger",              "value",                        "joints");
GLTFPointerAliases .addAlias ("MetadataInteger",              "value",                        "skeleton");
GLTFPointerAliases .addAlias ("OrthoViewpoint",               "farDistance",                  "zfar");
GLTFPointerAliases .addAlias ("OrthoViewpoint",               "nearDistance",                 "znear");
GLTFPointerAliases .addAlias ("PhysicalMaterial",             "emissiveColor",                "emissive");
GLTFPointerAliases .addAlias ("PhysicalMaterial",             "normalScale",                  "scale");
GLTFPointerAliases .addAlias ("PhysicalMaterial",             "occlusionStrength",            "strength");
GLTFPointerAliases .addAlias ("PointLight",                   "radius",                       "range");
GLTFPointerAliases .addAlias ("Script",                       "translation",                  "offset");
GLTFPointerAliases .addAlias ("SpecularGlossinessMaterial",   "emissiveColor",                "emissive");
GLTFPointerAliases .addAlias ("SpecularGlossinessMaterial",   "normalScale",                  "scale");
GLTFPointerAliases .addAlias ("SpecularGlossinessMaterial",   "occlusionStrength",            "strength");
GLTFPointerAliases .addAlias ("SpotLight",                    "beamWidth",                    "innerConeAngle");
GLTFPointerAliases .addAlias ("SpotLight",                    "cutOffAngle",                  "outerConeAngle");
GLTFPointerAliases .addAlias ("SpotLight",                    "radius",                       "range");
GLTFPointerAliases .addAlias ("Switch",                       "whichChoice",                  "scene");
GLTFPointerAliases .addAlias ("TriangleFanSet",               "solid",                        "doubleSided");
GLTFPointerAliases .addAlias ("TriangleSet",                  "solid",                        "doubleSided");
GLTFPointerAliases .addAlias ("TriangleSet",                  "solid",                        "doubleSided");
GLTFPointerAliases .addAlias ("TriangleStripSet",             "solid",                        "doubleSided");
GLTFPointerAliases .addAlias ("UnlitMaterial",                "emissiveColor",                "baseColor");
GLTFPointerAliases .addAlias ("Viewpoint",                    "farDistance",                  "zfar");
GLTFPointerAliases .addAlias ("Viewpoint",                    "fieldOfView",                  "yfov");
GLTFPointerAliases .addAlias ("Viewpoint",                    "nearDistance",                 "znear");
GLTFPointerAliases .addAlias ("Viewpoint",                    "nearDistance",                 "znear");

export default GLTFPointerAliases;
