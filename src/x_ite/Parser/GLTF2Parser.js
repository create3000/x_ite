import X3DParser          from "./X3DParser.js";
import X3DOptimizer       from "./X3DOptimizer.js";
import Fields             from "../Fields.js";
import X3DConstants       from "../Base/X3DConstants.js";
import FileLoader         from "../InputOutput/FileLoader.js";
import URLs               from "../Browser/Networking/URLs.js";
import Layer              from "../Components/Layering/Layer.js";
import TraverseType       from "../Rendering/TraverseType.js";
import GLTFExtensions     from "./GLTFExtensions.js";
import GLTFPointerAliases from "./GLTFPointerAliases.js";
import Algorithm          from "../../standard/Math/Algorithm.js";
import Vector2            from "../../standard/Math/Numbers/Vector2.js";
import Vector3            from "../../standard/Math/Numbers/Vector3.js";
import Quaternion         from "../../standard/Math/Numbers/Quaternion.js";
import Rotation4          from "../../standard/Math/Numbers/Rotation4.js";
import Matrix4            from "../../standard/Math/Numbers/Matrix4.js";
import Color3             from "../../standard/Math/Numbers/Color3.js";
import Color4             from "../../standard/Math/Numbers/Color4.js";
import Box3               from "../../standard/Math/Geometry/Box3.js";
import $                  from "../../lib/helper.js";
// import DEVELOPMENT        from "../DEVELOPMENT.js";

// https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
// https://github.com/KhronosGroup/glTF-Sample-Assets

const
   REFERENCE          = URLs .getProviderURL (),
   SAMPLES_PER_SECOND = 10; // in 1/s, for cubic spline

function GLTF2Parser (scene)
{
   X3DParser    .call (this, scene);
   X3DOptimizer .call (this);

   // Optimizer

   this .removeEmptyGroups     = true;
   this .combineGroupingNodes  = true;
   this .optimizeInterpolators = true;

   // Globals

   this .extensions            = new Set ();
   this .textureCache          = new Map ();
   this .textureTransformNodes = [ ];
   this .skeletons             = new Map ();
   this .joints                = new Set ();
   this .animationScripts      = [ ];
   this .pointersProxies       = [ ];
}

Object .assign (GLTF2Parser,
{
   getEncoding ()
   {
      return "JSON";
   },
   isValid: (() =>
   {
      const keys = new Set ([
         "accessors",
         "animations",
         "asset",
         "buffers",
         "bufferViews",
         "cameras",
         "extensions",
         "extensionsRequired",
         "extensionsUsed",
         "externalAssets",
         "extras",
         "files",
         "images",
         "materials",
         "meshes",
         "nodes",
         "samplers",
         "scene",
         "scenes",
         "shapes",
         "skins",
         "textures",
         "uniqueIds",
      ]);

      return function (input)
      {
         if (!(input instanceof Object))
            return false;

         if (!Object .keys (input) .every (key => keys .has (key)))
            return false;

         if (!(input .asset ?.version >= 2.0))
            return false;

         return true;
      };
   })(),
});

Object .assign (Object .setPrototypeOf (GLTF2Parser .prototype, X3DParser .prototype),
   X3DOptimizer .prototype,
{
   setInput (json)
   {
      this .input = json;
   },
   setBuffers (buffers)
   {
      this .buffers = buffers;
   },
   parseIntoScene (resolve, reject)
   {
      this .rootObject (this .input)
         .then (resolve)
         .catch (reject);
   },
   async rootObject (glTF)
   {
      if (!(glTF instanceof Object))
         return;

      const
         browser    = this .getBrowser (),
         scene      = this .getScene (),
         components = new Set ();

      // Get components and extensions.

      this .mainObject (glTF, components);
      this .assetObject (glTF .asset, glTF .extensions);
      await this .extensionsArray (glTF .extensionsRequired, this .extensions, components);
      await this .extensionsArray (glTF .extensionsUsed,     this .extensions, components);

      // Load profile and components.

      scene .setEncoding ("GLTF");
      scene .setProfile (browser .getProfile ("Interchange"));

      for (const component of components)
         scene .updateComponent (browser .getComponent (component));

      await browser .loadComponents (scene);

      // Create scene nodes.

      this .extensionsObject (glTF, glTF .extensions);

      await this .buffersArray (glTF .buffers);
      this .bufferViewsArray (glTF .bufferViews);
      this .accessorsArray   (glTF .accessors);
      this .samplersArray    (glTF .samplers);

      await this .filesArray (glTF, "files");
      await this .filesArray (glTF, "images");
      await this .filesArray (glTF .extensions ?.EXT_texture_video, "videos");

      this .texturesArray   (glTF .textures);
      this .materialsArray  (glTF .materials);
      this .meshesArray     (glTF .meshes);
      this .camerasArray    (glTF .cameras);
      this .skinsArray      (glTF .skins, glTF .nodes);
      this .nodesArray      (glTF .nodes);
      this .scenesArray     (glTF, glTF .scenes, glTF .scene);
      this .skinsHumanoid   ();
      this .skinsBBox       ();
      this .animationsArray (glTF .animations);

      this .addBehaviorNodes (glTF, glTF .extensions ?.KHR_interactivity);
      this .viewpointsCenterOfRotation (scene);
      this .optimizeSceneGraph (scene .getRootNodes ());

      this .exportGroup ("Behavior",          this .behavior);
      this .exportGroup ("EnvironmentLights", this .envLights);
      this .exportGroup ("Lights",            this .lights);
      this .exportGroup ("Viewpoints",        this .cameras);
      this .exportGroup ("Animations",        glTF .animations);

      this .purgePointerProxies ();
      this .materialVariantsSwitch ();

      return scene;
   },
   mainObject (glTF, components)
   {
      if (glTF .skins)
         components .add ("HAnim");

      if (glTF .asset .version < 2.1)
         return;

      if (Array .isArray (glTF .materials))
      {
         for (const material of glTF .materials)
         {
            // glTF 2.1: Promoted Extension Functionality
            // https://github.com/KhronosGroup/glTF/issues/2592

            if (material ?.emissiveStrength === undefined)
               continue;

            if (material ?.extensions ?.KHR_materials_emissive_strength)
               continue;

            material .extensions ??= { };

            material .extensions .KHR_materials_emissive_strength = {
               emissiveStrength: material .emissiveStrength,
            };

            components .add ("X_ITE");
         }
      }

      // Animation channel `visible` uses a BooleanSequencer.
      if (glTF .animations)
         components .add ("EventUtilities");
   },
   assetObject (asset, extensions)
   {
      if (!(asset instanceof Object))
         return;

      const scene = this .getScene ();

      for (const [key, value] of Object .entries (asset))
      {
         if (typeof value !== "string")
            continue;

         if (/^(?:thumbnail|version)$/ .test (key))
            continue;

         scene .addMetaData (key, value);
      }

      if (asset .extras instanceof Object)
      {
         for (const [key, value] of Object .entries (asset .extras))
         {
            if (typeof value !== "string")
               continue;

            scene .addMetaData (key, value);
         }
      }

      if (asset .extensions ?.KHR_xmp_json_ld instanceof Object)
      {
         const packet = asset .extensions .KHR_xmp_json_ld .packet;

         this .khrXmpJsonLdObject (packet, extensions ?.KHR_xmp_json_ld);
      }

      if (extensions ?.VRM ?.meta instanceof Object)
      {
         for (const [key, value] of Object .entries (extensions .VRM .meta))
         {
            if (typeof value !== "string")
               continue;

            scene .addMetaData (key, value);
         }
      }
   },
   async extensionsArray (extensions, extensionSet, components)
   {
      if (!Array .isArray (extensions))
         return;

      const browser = this .getBrowser ();

      for (const extension of extensions)
      {
         if (!GLTFExtensions .has (extension))
            console .warn (`glTF extension '${extension}' is not supported by ${browser .name} and is being ignored.`);

         extensionSet .add (extension);

         switch (extension)
         {
            case "EXT_lights_image_based":
            {
               components .add ("CubeMapTexturing");
               break;
            }
            // https://github.com/KhronosGroup/glTF/pull/1956
            // case "KHR_lights_environment": // in development
            // {
            //    break;
            // },
            case "EXT_mesh_gpu_instancing":
            case "KHR_materials_anisotropy":
            case "KHR_materials_clearcoat":
            case "KHR_materials_diffuse_transmission":
            case "KHR_materials_dispersion":
            case "KHR_materials_emissive_strength":
            case "KHR_materials_ior":
            case "KHR_materials_iridescence":
            case "KHR_materials_pbrSpecularGlossiness":
            case "KHR_materials_retroreflection":
            case "KHR_materials_scatter":
            case "KHR_materials_sheen":
            case "KHR_materials_specular":
            case "KHR_materials_transmission":
            case "KHR_materials_volume":
            case "KHR_node_hoverability":
            case "KHR_node_selectability":
            {
               components .add ("X_ITE");
               break;
            }
            case "KHR_animation_pointer":
            {
               components .add ("EventUtilities");
               components .add ("Scripting");
               break;
            }
            case "KHR_gaussian_splatting":
            {
               components .add ("GaussianSplats");
               break;
            }
            case "KHR_interactivity":
            {
               components .add ("X_ITE");
               components .add ("Scripting");
               break;
            }
            case "KHR_physics_rigid_bodies":
            {
               components .add ("RigidBodyPhysics");
               components .add ("Scripting");
               break;
            }
            case "KHR_texture_transform":
            {
               components .add ("Texturing3D");
               break;
            }
            case "KHR_draco_mesh_compression":
            {
               this .draco ??= await this .getLibrary ("draco_decoder_gltf.js");
               break;
            }
            case "KHR_meshopt_compression":
            case "EXT_meshopt_compression":
            {
               this .MeshoptDecoder ??= await this .getLibrary ("meshopt_decoder.js");
               await this .MeshoptDecoder .ready;
               break;
            }
         }
      }
   },
   getLibrary: (() =>
   {
      const libraries = new Map ();

      return function (file)
      {
         return libraries .getOrInsertComputed (file, async () =>
         {
            const
               response = await fetch (URLs .getLibraryURL (file)),
               text     = await response .text (),
               library  = await new Function (text) ();

            return library;
         });
      };
   })(),
   extensionsObject (glTF, extensions)
   {
      if (!(extensions instanceof Object))
         return;

      for (const [key, value] of Object .entries (extensions))
      {
         switch (key)
         {
            case "KHR_implicit_shapes":
               this .khrImplicitShapes (value);
               break;
            case "KHR_interactivity":
               this .hhrInteractivity (glTF, value);
               break;
            case "EXT_lights_image_based":
               this .extLightsImageBasedObject (value);
               break;
               // https://github.com/KhronosGroup/glTF/pull/1956
            // case "KHR_lights_environment": // in development
            //    this .khrLightsEnvironment (value);
            //    break;
            case "KHR_lights_punctual":
               this .khrLightsPunctualObject (value);
               break;
            case "KHR_materials_variants":
               this .khrMaterialsVariantsObjectVariants (value);
               break;
         }
      }
   },
   khrImplicitShapes ({ shapes })
   {
      if (!Array .isArray (shapes))
         return;

      this .implicitShapes = shapes .map (shape => this .implicitShape (shape));
   },
   implicitShape (shape)
   {
      const
         scene     = this .getScene (),
         shapeNode = scene .createNode ("Shape", false);

      switch (shape ?.type)
      {
         case "box":
         {
            const
               geometryNode = scene .createNode ("Box", false),
               size         = new Vector3 (1);

            this .vectorValue (shape .box ?.size, size);

            geometryNode ._size  = size;
            shapeNode ._geometry = geometryNode;

            geometryNode .setup ();
            break;
         }
         case "capsule":
         {
            // TODO: create Capsule.

            const geometryNode = scene .createNode ("Cylinder", false);

            geometryNode ._height = this .numberValue (shape .capsule ?.height, 0.5);
            geometryNode ._radius = Math .max (this .numberValue (shape .capsule ?.radiusBottom, 0.25),
               this .numberValue (shape .capsule ?.radiusTop, 0.25));

            shapeNode ._geometry = geometryNode;

            geometryNode .setup ();
            break;
         }
         case "cylinder":
         {
            const geometryNode = scene .createNode ("Cylinder", false);

            geometryNode ._height = this .numberValue (shape .cylinder ?.height, 0.5);
            geometryNode ._radius = Math .max (this .numberValue (shape .cylinder ?.radiusBottom, 0.25),
               this .numberValue (shape .cylinder ?.radiusTop, 0.25));

            shapeNode ._geometry = geometryNode;

            geometryNode .setup ();
            break;
         }
         case "plane":
         {
            const
               geometryNode   = scene .createNode ("IndexedTriangleSet", false),
               coordinateNode = scene .createNode ("Coordinate", false);

            const
               x = this .numberValue (shape .sphere ?.sizeX, 1) / 2,
               z = this .numberValue (shape .sphere ?.sizeZ, 1) / 2;

            /* 3---2
             * | / |
             * 0---1
             */

            coordinateNode ._point = [
               -x, 0,  z,
                x, 0,  z,
                x, 0, -z,
               -x, 0, -z,
            ];

            geometryNode ._index = [0, 1, 2, 0, 2, 3];
            geometryNode ._coord = coordinateNode;
            shapeNode ._geometry = geometryNode;

            coordinateNode .setup ();
            geometryNode .setup ();
            break;
         }
         case "sphere":
         {
            const geometryNode = scene .createNode ("Sphere", false);

            geometryNode ._radius = this .numberValue (shape .sphere ?.radius, 0.5);
            shapeNode ._geometry  = geometryNode;

            geometryNode .setup ();
            break;
         }
      }

      shapeNode .setup ();

      return shapeNode;
   },
   physicsMaterialObject (index)
   {
      const physicsMaterial = this .input .extensions ?.KHR_physics_rigid_bodies ?.physicsMaterials ?.[index]
         ?? (this .defaultPhysicsMaterial ??= { });

      return physicsMaterial .node ??= (() =>
      {
         const
            scene                   = this .getScene (),
            collisionCollectionNode = scene .createNode ("CollisionCollection", false);

         collisionCollectionNode ._appliedParameters    = ["BOUNCE", "FRICTION_COEFFICIENT_2"];
         collisionCollectionNode ._bounce               = this .numberValue (physicsMaterial .restitution, 0);
         collisionCollectionNode ._bounceCombine        = this .stringValue (physicsMaterial .restitutionCombine, "MINIMUM") ?.toUpperCase ();
         collisionCollectionNode ._frictionCoefficients = new Vector2 (this .numberValue (physicsMaterial .staticFriction, 0.5), this .numberValue (physicsMaterial .dynamicFriction, 0.5));
         collisionCollectionNode ._frictionCombine      = this .stringValue (physicsMaterial .frictionCombine, "MAXIMUM").toUpperCase ();

         this .collisionCollections .push (collisionCollectionNode);

         return collisionCollectionNode;
      })();
   },
   hhrInteractivity (glTF, KHR_interactivity)
   {
      if (!(KHR_interactivity instanceof Object))
         return;

      if (!(KHR_interactivity .graphs instanceof Array))
         return;

      const
         scene          = this .getScene (),
         behaviorEngine = scene .createNode ("BehaviorEngine", false);

      behaviorEngine ._version = glTF .asset .version;
      behaviorEngine ._graph   = KHR_interactivity .graph;
      behaviorEngine ._graphs  = KHR_interactivity .graphs .map (graph => JSON .stringify (graph));

      scene .addExportedNode (scene .getUniqueExportName ("BehaviorEngine"), behaviorEngine);

      this .behavior       = [{ node: behaviorEngine }];
      this .behaviorEngine = behaviorEngine;
      this .behaviorNodes  = new Set ();

      KHR_interactivity .pointers = [behaviorEngine];
   },
   addBehaviorNodes (glTF, KHR_interactivity)
   {
      if (!this .behavior)
         return;

      // Collect pointers.

      const pointers = new Set ();

      for (const graph of KHR_interactivity .graphs)
      {
         if (!(graph .nodes instanceof Array))
            continue;

         for (const node of graph .nodes)
         {
            const value = node ?.configuration ?.pointer ?.value;

            if (!Array .isArray (value))
               continue;

            for (const pointer of value)
               pointers .add (pointer);
         }
      }

      // Collect behavior nodes.

      // Add all scene pointers.

      pointers .add ("/scenes");

      if (Array .isArray (glTF .scenes))
      {
         for (const s of glTF .scenes .keys ())
            pointers .add (`/scenes/${s}`);
      }

      // Add all camera pointers.

      if (Array .isArray (glTF .cameras))
      {
         for (const c of glTF .cameras .keys ())
            pointers .add (`/cameras/${c}`);
      }

      // Add all materials pointers.

      if (Array .isArray (glTF .materials))
      {
         for (const c of glTF .materials .keys ())
            pointers .add (`/materials/${c}`);
      }

      // Add all primitives pointers.

      if (Array .isArray (glTF .meshes))
      {
         const numMeshes = glTF .meshes .length;

         for (let m = 0; m < numMeshes; ++ m)
         {
            const numPrimitives = glTF .meshes [m] .primitives ?.length ?? 0;

            for (let p = 0; p < numPrimitives; ++ p)
               pointers .add (`/meshes/${m}/primitives/${p}/material`);
         }
      }

      // Add skin pointers.

      if (Array .isArray (glTF .skins))
      {
         const numSkins = glTF .skins .length;

         for (let s = 0; s < numSkins; ++ s)
            pointers .add (`/skins/${s}/joints`);
      }

      // Add all nodes matrix pointer if KHR_node_hoverability and KHR_node_selectability.

      if (this .extensions .has ("KHR_node_hoverability") || this .extensions .has ("KHR_node_selectability"))
      {
         const length = glTF .nodes ?.length ?? 0;

         for (let n = 0; n < length; ++ n)
            pointers .add (`/nodes/${n}/matrix`);
      }

      // Collect nodes from pointers.

      for (const pointer of pointers)
      {
         const key = pointer .match (/^\/([^/]+)\/[{[].*?[\]}]/);

         if (key)
         {
            // Top level pointers

            const length = glTF [key [1]] ?.length ?? 0;

            for (let i = 0; i < length; ++ i)
               this .addBehaviorNode (pointer .replace (/[{[].*?[\]}]/, i), this .behaviorNodes);
         }
         else if (/^\/extensions\/KHR_lights_punctual\/lights\/[{[].*?[\]}]/ .test (pointer))
         {
            // Top level pointers

            const length = glTF .extensions ?.KHR_lights_punctual ?.lights ?.length ?? 0;

            for (let i = 0; i < length; ++ i)
               this .addBehaviorNode (pointer .replace (/[{[].*?[\]}]/, i), this .behaviorNodes);
         }
         else
         {
            this .addBehaviorNode (pointer, this .behaviorNodes);
         }
      }

      // Make pointers unique.

      for (const node of this .behaviorNodes)
      {
         const value = node .getMetaData ("Interactivity/pointer", new Fields .MFString ());

         node .setMetaData ("Interactivity/pointer", REFERENCE, Fields .MFString .from (new Set (value)));
      }

      // Add behavior nodes.

      this .behaviorEngine ._nodes = Array .from (this .behaviorNodes);
      this .behaviorEngine .setup ();
   },
   addBehaviorNode (pointer, behaviorNodes)
   {
      // Normalize array pointers.
      pointer = pointer
         .replace (/^(\/nodes\/\d+\/weights)\/.*$/, "$1")
         .replace (/^(\/skins\/\d+\/joints)\/.*$/, "$1")
         .replace (/\.length$/, "");

      // Replace this just to find an node.
      const search = pointer
         .replace (/^(\/scenes|\/scenes\/\d+|\/scenes\/\d+\/nodes\/\d+)$/, "$1/metadata")
         .replace (/^(\/nodes\/\d+\/camera|\/cameras\/\d+)$/, "$1/metadata")
         .replace (/^(\/nodes\/\d+)\/(?:matrix|globalMatrix)$/, "$1/translation")
         .replace (/^(\/meshes\/\d+\/primitives\/\d+\/material|\/materials\/\d+)$/, "$1/transparency")
         .replace (/^(\/extensions\/KHR_lights_punctual\/lights\/\d+)$/, "$1/metadata");

      const [node, field] = this .getPointer (search);

      if (!(node && field))
      {
         // if (DEVELOPMENT)
            // console .warn (`No node found for pointer '${pointer}'.`);

         return;
      }

      const type = node .getType ();

      for (let t = type .length - 1; t >= 0; -- t)
      {
         switch (type [t])
         {
            case X3DConstants .X3DLightNode:
            {
               const lightIndexMatch = pointer .match (/\/light\/(\d+)/);

               if (!lightIndexMatch)
                  break;

               const lightIndex = +lightIndexMatch [1];

               node .setMetaData ("Interactivity/light", REFERENCE, new Fields .SFInt32 (lightIndex));
               break;
            }
            case X3DConstants .X3DMaterialNode:
            {
               const materialIndexMatch = pointer .match (/^\/materials\/(\d+)/);

               if (!materialIndexMatch)
                  break;

               const materialIndex = +materialIndexMatch [1];

               node .setMetaData ("Interactivity/material", REFERENCE, new Fields .SFInt32 (materialIndex));
               break;
            }
            case X3DConstants .X3DTransformMatrix3DNode:
            {
               const nodeIndexMatch = pointer .match (/^\/nodes\/(\d+)\/[^/]+$/);

               if (!nodeIndexMatch)
                  break;

               const
                  nodeIndex      = +nodeIndexMatch [1],
                  { mesh, skin } = this .nodes [nodeIndex];

               node .setMetaData ("Interactivity/node", REFERENCE, new Fields .SFInt32 (nodeIndex));

               if (mesh !== undefined)
                  node .setMetaData (`Interactivity/mesh`, REFERENCE, new Fields .SFInt32 (mesh));

               if (skin !== undefined)
                  node .setMetaData (`Interactivity/skin`, REFERENCE, new Fields .SFInt32 (skin));

               break;
            }
            case X3DConstants .X3DViewpointNode:
            {
               const cameraIndexMatch = pointer .match (/^\/cameras\/(\d+)/);

               if (!cameraIndexMatch)
                  break;

               const cameraIndex = +cameraIndexMatch [1];

               node .setMetaData ("Interactivity/camera", REFERENCE, new Fields .SFInt32 (cameraIndex));
               break;
            }
            default:
               continue;
         }

         break;
      }

      const value = node .getMetaData ("Interactivity/pointer", new Fields .MFString ());

      value .push (pointer);
      node .setMetaData ("Interactivity/pointer", REFERENCE, value);

      behaviorNodes .add (node);
   },
   extLightsImageBasedObject (EXT_lights_image_based)
   {
      if (!(EXT_lights_image_based instanceof Object))
         return;

      this .envLightsArray (EXT_lights_image_based .lights);
   },
   envLightsArray (lights)
   {
      if (!Array .isArray (lights))
         return;

      this .envLights = lights;
   },
   envLightObject (index)
   {
      const light = this .envLights ?.[index];

      if (!(light instanceof Object))
         return null;

      if (light .node)
         return light .node;

      const
         scene      = this .getScene (),
         lightNode  = scene .createNode ("EnvironmentLight", false),
         name       = `EnvironmentLight${index + 1}`,
         quaternion = new Quaternion ();

      scene .addNamedNode    (scene .getUniqueName       (name), lightNode);
      scene .addExportedNode (scene .getUniqueExportName (name), lightNode);

      lightNode ._global    = false;
      lightNode ._intensity = this .numberValue (light .intensity, 1);

      if (this .vectorValue (lightNode .rotation, quaternion))
         lightNode ._rotation = new Rotation4 (0, 0, 1, Math .PI) .multRight (Rotation4 .fromQuaternion (quaternion));
      else
         lightNode ._rotation = new Rotation4 (0, 0, 1, Math .PI);

      if (light .irradianceCoefficients instanceof Array)
      {
         for (const irradianceCoefficient of light .irradianceCoefficients)
         {
            if (!Array .isArray (irradianceCoefficient))
               continue;

            lightNode ._diffuseCoefficients .push (... irradianceCoefficient);
         }
      }

      if (light .specularImages instanceof Array)
      {
         const
            specularTextureNode = scene .createNode ("ComposedCubeMapTexture", false),
            baseImages          = light .specularImages [0];

         if (Array .isArray (baseImages))
         {
            const faces = ["right", "left", "bottom", "top", "front", "back"];

            for (const [i, image] of baseImages .map (image => this .images [image]) .entries ())
            {
               const
                  textureNode = scene .createNode ("ImageTexture", false),
                  name        = this .sanitizeName (image ?.name);

               if (name)
                  scene .addNamedNode (scene .getUniqueName (name), textureNode);

               textureNode ._description = image ?.name ?? `${$.toUpperCaseFirst (faces [i])} Texture`;
               textureNode ._url         = image ? [image .uri] : [ ];
               textureNode .setup ();

               specularTextureNode [`_${faces [i]}Texture`] = textureNode;
            }

            specularTextureNode .setup ();

            lightNode ._specularTexture = specularTextureNode;
         }
      }

      lightNode .setup ();

      light .pointers = [lightNode];

      return light .node = lightNode;
   },
   khrLightsPunctualObject (KHR_lights_punctual)
   {
      if (!(KHR_lights_punctual instanceof Object))
         return;

      this .lightsArray (KHR_lights_punctual .lights);
   },
   lightsArray (lights)
   {
      if (!Array .isArray (lights))
         return;

      this .lights = lights;
   },
   lightObject (extension)
   {
      const
         index = extension .light,
         light = this .lights ?.[index];

      extension .light = light;

      if (!(light instanceof Object))
         return null;

      if (light .node)
         return light .node;

      const lightNode = this .lightType (light);

      if (!lightNode)
         return null;

      const
         scene = this .getScene (),
         name  = this .sanitizeName (light .name) || `Light${index + 1}`;

      const color = new Color3 (1);

      if (this .vectorValue (light .color, color))
         lightNode ._color = color;

      lightNode ._global    = true;
      lightNode ._intensity = this .numberValue (light .intensity, 1);

      lightNode .setup ();

      scene .addNamedNode    (scene .getUniqueName       (name), lightNode);
      scene .addExportedNode (scene .getUniqueExportName (name), lightNode);

      light .pointers = [lightNode];

      return light .node = lightNode;
   },
   lightType (light)
   {
      switch (light .type)
      {
         case "directional":
            return this .directionalLight (light);
         case "spot":
            return this .spotLight (light);
         case "point":
            return this .pointLight (light);
      }
   },
   directionalLight ()
   {
      const
         scene     = this .getScene (),
         lightNode = scene .createNode ("DirectionalLight", false);

      return lightNode;
   },
   spotLight (light)
   {
      const
         scene     = this .getScene (),
         lightNode = scene .createNode ("SpotLight", false);

      lightNode ._radius      = this .numberValue (light .range, 0) || -1;
      lightNode ._cutOffAngle = this .numberValue (light .spot ?.outerConeAngle, Math .PI / 4);
      lightNode ._beamWidth   = this .numberValue (light .spot ?.innerConeAngle, 0);

      light .spot ??= { };
      light .spot .pointers = [lightNode];

      return lightNode;
   },
   pointLight (light)
   {
      const
         scene     = this .getScene (),
         lightNode = scene .createNode ("PointLight", false);

      lightNode ._radius = this .numberValue (light .range, 0) || -1;

      return lightNode;
   },
   khrMaterialsVariantsObjectVariants (KHR_materials_variants)
   {
      if (!(KHR_materials_variants instanceof Object))
         return;

      const variants = KHR_materials_variants .variants;

      if (!Array .isArray (variants))
         return;

      this .materialVariants     = variants;
      this .materialVariantNodes = [ ];
   },
   khrXmpJsonLdObject (index, KHR_xmp_json_ld)
   {
      if (!(KHR_xmp_json_ld instanceof Object))
         return;

      const
         scene  = this .getScene (),
         packet = KHR_xmp_json_ld .packets [index];

      for (const [key, value] of Object .entries (packet))
      {
         const match = key .match (/\w+:(.*)/);

         if (!match)
            continue;

         const k = match [1];

         if (value instanceof Object)
         {
            const array = value ["@set"] ?? value ["@list"];

            if (Array .isArray (array))
            {
               const v = array .map (v => v .toString ()) .join (", ");

               scene .addMetaData (k, v);
               continue;
            }

            if (value ["rdf:_1"] ?.["@value"])
            {
               const v = value ["rdf:_1"] ["@value"];

               scene .addMetaData (k, v);
               continue;
            }
         };

         if (typeof value !== "string")
            continue;

         const v = value;

         scene .addMetaData (k, v);
      }
   },
   async buffersArray (buffers)
   {
      if (!Array .isArray (buffers))
         return this .buffers = [ ];

      this .buffers = await Promise .all (buffers .map ((buffer, i) => this .bufferObject (buffer, i)));
   },
   async bufferObject (buffer, i)
   {
      if (!(buffer instanceof Object))
         return;

      if (!buffer .uri)
         return this .buffers [i];

      this .getScene () .addLoadingObject (buffer);

      const
         url         = new Fields .MFString (new URL (buffer .uri, this .getScene () .getBaseURL ())),
         arrayBuffer = await FileLoader .loadDocument (this .getBrowser () .getWorld (), url, { dataAsString: false });

      this .getScene () .removeLoadingObject (buffer);

      return arrayBuffer;
   },
   bufferViewsArray (bufferViews)
   {
      if (!Array .isArray (bufferViews))
         return this .bufferViews = [ ];

      this .bufferViews = bufferViews;

      for (const bufferView of bufferViews)
         bufferView .getBuffer = (componentType) => this .bufferViewObject (bufferView, componentType);
   },
   bufferViewObject: (() =>
   {
      const ComponentSize = new Map ([
         [5120, 1], // Int8Array
         [5121, 1], // Uint8Array
         [5122, 2], // Int16Array
         [5123, 2], // Uint16Array
         [5124, 4], // Int32Array
         [5125, 4], // Uint32Array
         [5134, 8], // BigInt64Array
         [5135, 8], // BigUint64Array
         [5131, 2], // Float16Array
         [5126, 4], // Float32Array
         [5130, 8], // Float64Array
      ]);

      return function (bufferView, componentType)
      {
         if (!(bufferView instanceof Object))
            return;

         if (bufferView .buffer instanceof Object)
            return bufferView .buffer;

         const meshopt = bufferView .extensions ?.KHR_meshopt_compression
            ?? bufferView .extensions ?.EXT_meshopt_compression;

         if (meshopt instanceof Object)
         {
            const
               MeshoptDecoder = this .MeshoptDecoder,
               byteOffset     = meshopt .byteOffset || 0,
               byteLength     = meshopt .byteLength,
               byteStride     = meshopt .byteStride,
               count          = meshopt .count,
               mode           = meshopt .mode,
               filter         = meshopt .filter || "NONE",
               buffer         = this .buffers [meshopt .buffer];

            const
               componentSize   = ComponentSize .get (componentType),
               componentCount  = byteStride / componentSize,
               viewArrayLength = count * componentCount * componentSize,
               encoded         = new Uint8Array (buffer, byteOffset, byteLength),
               decoded         = new Uint8Array (viewArrayLength);

            MeshoptDecoder .decodeGltfBuffer (
               decoded,
               count,
               byteStride,
               encoded,
               mode,
               filter
            );

            return bufferView .buffer = decoded .buffer;
         }
         else
         {
            const buffer = this .buffers [bufferView .buffer];

            if (!buffer)
               return;

            const
               byteOffset = bufferView .byteOffset || 0,
               byteLength = bufferView .byteLength;

            return bufferView .buffer = buffer .slice (byteOffset, byteOffset + byteLength);
         }
      };
   })(),
   accessorsArray (accessors)
   {
      if (!Array .isArray (accessors))
         return this .accessors = [ ];

      this .accessors = accessors;

      for (const accessor of accessors)
         this .accessorObject (accessor);
   },
   accessorObject: (() =>
   {
      // https://github.com/KhronosGroup/glTF/blob/2e51b3a2c5078a29f5c0d7aee567eb1d926265b4/extensions/2.0/Khronos/KHR_accessor_float64/README.md

      const TypedArrays = new Map ([
         [5120, Int8Array],
         [5121, Uint8Array],
         [5122, Int16Array],
         [5123, Uint16Array],
         [5124, Int32Array],
         [5125, Uint32Array],
         [5134, BigInt64Array],
         [5135, BigUint64Array],
         [5131, Float16Array],
         [5126, Float32Array],
         [5130, Float64Array],
      ]);

      const Components = new Map ([
         ["SCALAR", 1],
         ["VEC2",   2],
         ["VEC3",   3],
         ["VEC4",   4],
         ["MAT2",   4],
         ["MAT3",   9],
         ["MAT4",   16],
      ]);

      return function (accessor)
      {
         if (!(accessor instanceof Object))
            return;

         Object .defineProperty (accessor, "array",
         {
            get: () =>
            {
               const
                  TypedArray = TypedArrays .get (accessor .componentType),
                  bufferView = this .bufferViews [accessor .bufferView || 0],
                  byteOffset = accessor .byteOffset || 0,
                  byteStride = bufferView .byteStride || 0,
                  components = Components .get (accessor .type),
                  count      = accessor .count || 0,
                  stride     = byteStride ? byteStride / TypedArray .BYTES_PER_ELEMENT : components,
                  length     = Math .min (stride * count, (bufferView .byteLength - byteOffset) / TypedArray .BYTES_PER_ELEMENT),
                  array      = new TypedArray (bufferView .getBuffer (accessor .componentType), byteOffset, length);

               let value;

               value = this .denseArray (TypedArray, components, count, stride, array);
               value = this .sparseObject (accessor, components, value);
               value = this .normalizedArray (accessor, value);

               Object .defineProperty (accessor, "array", { value });

               return value;
            },
            configurable: true,
         });
      };
   })(),
   denseArray (TypedArray, components, count, stride, array)
   {
      if (stride === components)
         return array;

      const
         length = count * components,
         dense  = new TypedArray (length);

      for (let i = 0, j = 0; i < length; j += stride)
      {
         for (let c = 0; c < components; ++ c, ++ i)
            dense [i] = array [j + c];
      }

      return dense;
   },
   sparseObject: (() =>
   {
      const TypedArrays = new Map ([
         [5121, Uint8Array],
         [5123, Uint16Array],
         [5125, Uint32Array],
      ]);

      return function ({ sparse }, components, array)
      {
         if (!(sparse instanceof Object))
            return array;

         if (!(sparse .indices instanceof Object))
            return array;

         if (!(sparse .values instanceof Object))
            return array;

         const
            componentType     = sparse .indices .componentType,
            IndicesTypedArray = TypedArrays .get (componentType),
            indicesBufferView = this .bufferViews [sparse .indices .bufferView],
            indicesByteOffset = sparse .indices .byteOffset,
            indices           = new IndicesTypedArray (indicesBufferView .getBuffer (componentType), indicesByteOffset, sparse .count);

         const
            ValuesTypedArray = array .constructor,
            valuesBufferView = this .bufferViews [sparse .values .bufferView],
            valuesByteOffset = sparse .values .byteOffset,
            values           = new ValuesTypedArray (valuesBufferView .getBuffer (), valuesByteOffset, sparse .count * components);

         array = array .slice ();

         let v = 0;

         for (const i of indices)
         {
            for (let c = 0; c < components; ++ c, ++ v)
               array [i * components + c] = values [v];
         }

         return array;
      };
   })(),
   normalizedArray ({ normalized, componentType }, array)
   {
      if (!normalized)
         return array;

      switch (componentType)
      {
         case 5120: // Int8Array
            return Float32Array .from (array, v => Math .max (v / 127, -1));
         case 5121: // Uint8Array
            return Float32Array .from (array, v => v / 255);
         case 5122: // Int16Array
            return Float32Array .from (array, v => Math .max (v / 32767, -1));
         case 5123: // Uint16Array
            return Float32Array .from (array, v => v / 65535);
         case 5124: // Int32Array
            return Float32Array .from (array, v => Math .max (v / 2147483647, -1));
         case 5125: // Uint32Array
            return Float32Array .from (array, v => v / 4294967295);
         // Their normalized property MUST NOT be set to true:
         case 5134: // BigInt64Array
         case 5135: // BigUint64Array
         case 5131: // Float16Array
         case 5126: // Float32Array
         case 5130: // Float64Array
            return array;
      }
   },
   samplersArray (samplers)
   {
      if (!Array .isArray (samplers))
         return this .samplers = [ ];

      this .samplers = samplers;

      for (const sampler of samplers)
         this .samplerObject (sampler);
   },
   samplerObject: (() =>
   {
      const MinificationFilters = new Map ([
         [9728, ["NEAREST_PIXEL",                false]],
         [9729, ["AVG_PIXEL",                    false]],
         [9984, ["NEAREST_PIXEL_NEAREST_MIPMAP", true]],
         [9985, ["AVG_PIXEL_NEAREST_MIPMAP",     true]],
         [9986, ["NEAREST_PIXEL_AVG_MIPMAP",     true]],
         [9987, ["AVG_PIXEL_AVG_MIPMAP",         true]],
      ]);

      const MagnificationFilters = new Map ([
         [9728, "NEAREST_PIXEL"],
         [9729, "AVG_PIXEL"],
      ]);

      const BoundaryModes = new Map ([
         [33071, "CLAMP_TO_EDGE"],
         [33648, "MIRRORED_REPEAT"],
         [10497, "REPEAT"],
      ]);

      return function (sampler)
      {
         if (!(sampler instanceof Object))
            return;

         Object .defineProperty (sampler, "texturePropertiesNode",
         {
            get: () =>
            {
               const
                  scene                 = this .getScene (),
                  texturePropertiesNode = scene .createNode ("TextureProperties", false),
                  name                  = this .sanitizeName (sampler .name);

               if (name)
                  scene .addNamedNode (scene .getUniqueName (name), texturePropertiesNode);

               // minFilter

               const minificationFilter = MinificationFilters .get (sampler .minFilter) ?? ["AVG_PIXEL_AVG_MIPMAP", true];

               texturePropertiesNode ._minificationFilter = minificationFilter [0];
               texturePropertiesNode ._generateMipMaps    = minificationFilter [1];

               // magFilter

               texturePropertiesNode ._magnificationFilter = MagnificationFilters .get (sampler .magFilter) ?? "AVG_PIXEL";

               // boundaryMode

               texturePropertiesNode ._boundaryModeS = BoundaryModes .get (sampler .wrapS) ?? "REPEAT";
               texturePropertiesNode ._boundaryModeT = BoundaryModes .get (sampler .wrapT) ?? "REPEAT";

               // anisotropicDegree

               texturePropertiesNode ._anisotropicDegree = this .getBrowser () .getRenderingProperty ("MaxAnisotropicDegree");

               // setup

               texturePropertiesNode .setup ();

               Object .defineProperty (sampler, "texturePropertiesNode", { value: texturePropertiesNode });

               return texturePropertiesNode;
            },
            configurable: true,
         });
      };
   })(),
   async filesArray (object, property)
   {
      const files = object ?.[property];

      if (!Array .isArray (files))
         return;

      this [property] = await Promise .all (files .map ((file, index) => this .fileObject (file, index)));
   },
   async fileObject (file, index)
   {
      if (!(file instanceof Object))
         return;

      file .index = index;

      if (file .uri)
         return file;

      const bufferView = this .bufferViews [file .bufferView];

      if (!bufferView)
         return file;

      const
         buffer = bufferView .getBuffer (),
         blob   = new Blob ([new Uint8Array (buffer)], { type: file .mimeType }),
         uri    = await this .blobToDataUrl (blob);

      file .uri = uri;

      return file;
   },
   blobToDataUrl (blob)
   {
      return new Promise ((resolve, reject) =>
      {
         const fileReader = new FileReader ();

         fileReader .onload  = resolve;
         fileReader .onerror = reject;

         fileReader .readAsDataURL (blob);
      })
      .then (event => event .target .result);
   },
   texturesArray (textures)
   {
      if (!Array .isArray (textures))
         return;

      this .textures = textures;
   },
   textureObject (texture)
   {
      if (!(texture instanceof Object))
         return;

      if (texture .textureNode)
         return texture .textureNode;

      const
         videos = this .textureVideoObject (texture),
         images = this .textureImageObject (texture),
         medias = videos .length ? videos : images;

      if (!medias .length)
         return null;

      const
         key    = `${medias .map (media => media .index) .join (",")}:${texture .sampler}`,
         cached = this .textureCache .get (key);

      if (cached)
         return texture .textureNode = cached;

      const
         scene       = this .getScene (),
         textureNode = scene .createNode (videos .length ? "MovieTexture" : "ImageTexture", false),
         name        = this .sanitizeName (texture .name || medias [0] .name);

      if (name)
         scene .addNamedNode (scene .getUniqueName (name), textureNode);

      textureNode ._url                  = medias .map (image => image .uri);
      textureNode ._colorSpaceConversion = false;

      if (videos .length)
      {
         if (name)
            scene .addExportedNode (scene .getUniqueExportName (name), textureNode);

         textureNode ._loop = true;
      }

      const sampler = this .samplers [texture .sampler];

      if (sampler instanceof Object)
         textureNode ._textureProperties = sampler .texturePropertiesNode;

      textureNode .setup ();

      this .textureCache .set (key, textureNode);

      return texture .textureNode = textureNode;
   },
   textureVideoObject (texture)
   {
      const videos = [ ];

      if (this .extensions .has ("EXT_texture_video"))
         videos .push (this .videos [texture .extensions ?.EXT_texture_video ?.source]);

      return videos .filter (video => video);
   },
   textureImageObject (texture)
   {
      const images = [ ];

      this .textureImageExtensionsObject (texture .extensions, images);

      images .push (this .images [texture .source]);

      return images .filter (image => image);
   },
   textureImageExtensionsObject (extensions, images)
   {
      if (!(extensions instanceof Object))
         return;

      for (const [key, extension] of Object .entries (extensions))
      {
         if (!this .extensions .has (key))
            continue;

         switch (key)
         {
            case "KHR_texture_basisu":
            case "EXT_texture_avif":
            case "EXT_texture_webp":
               images .push (this .images [extension ?.source]);
               break;
         }
      }
   },
   materialsArray (materials)
   {
      if (!Array .isArray (materials))
         return this .materials = [ ];

      this .materials = materials;
   },
   materialObject ({ material })
   {
      if (!(material instanceof Object))
         return this .getDefaultAppearance ();

      if (material .appearanceNode)
         return material .appearanceNode;

      const texCoordIndices = this .getTexCoordIndices ("", material);

      this .texCoordIndex           = Array .from (texCoordIndices) .reduce ((p, c) => Math .max (p, c), -1);
      this .textureTransformNodes   = [ ];
      this .texCoordMappings        = new Map ();
      this .texCoordOfNode          = new Map ();
      this .texCoordExtensionOfNode = new Map ();
      material .texCoordMappings    = this .texCoordMappings;

      const
         scene          = this .getScene (),
         appearanceNode = scene .createNode ("Appearance", false),
         materialNode   = this .createMaterial (material),
         name           = this .sanitizeName (material .name);

      const emissiveFactor = new Color3 ();

      if (this .vectorValue (material .emissiveFactor, emissiveFactor))
         materialNode ._emissiveColor = emissiveFactor;

      materialNode ._emissiveTexture        = this .textureInfo    (material .emissiveTexture);
      materialNode ._emissiveTextureMapping = this .textureMapping (material .emissiveTexture);

      this .occlusionTextureInfo (material .occlusionTexture, materialNode);
      this .normalTextureInfo    (material .normalTexture,    materialNode);
      this .materialExtensions   (material .extensions,       materialNode);

      materialNode .setup ();

      for (const i of texCoordIndices)
      {
         const mapping = `TEXCOORD_${i}`;

         if (this .textureTransformNodes .length)
         {
            // If there are texture transform nodes, create a TextureTransform node for missing mappings.

            if (this .textureTransformNodes .every (node => node ._mapping !== mapping))
            {
               const textureTransformNode = scene .createNode ("TextureTransform", false);

               // Flip Y
               textureTransformNode ._mapping        = mapping;
               textureTransformNode ._translation .y = -1;
               textureTransformNode ._scale .y       = -1;

               textureTransformNode .setup ();

               this .textureTransformNodes .push (textureTransformNode);
            }
         }

         this .texCoordMappings .set (mapping, i);
      }

      if (name)
         scene .addNamedNode (scene .getUniqueName (name), appearanceNode);

      appearanceNode ._alphaMode        = this .stringValue (material .alphaMode, "OPAQUE");
      appearanceNode ._alphaCutoff      = this .numberValue (material .alphaCutoff, 0.5);
      appearanceNode ._material         = this .khrMaterialsUnlitObject (material .extensions ?.KHR_materials_unlit, materialNode);
      appearanceNode ._textureTransform = this .createMultiTextureTransform (appearanceNode ._material .getValue ());

      appearanceNode .setup ();

      material .pointers = [appearanceNode, appearanceNode ._material .getValue ()];

      return material .appearanceNode = appearanceNode;
   },
   getTexCoordIndices (key, object, indices = new Set ())
   {
      if (!(object instanceof Object))
         return indices;

      if (key .endsWith ("Texture") && !object ?.extensions ?.KHR_texture_transform)
         indices .add (object .texCoord || 0);

      for (const [key, value] of Object .entries (object))
         this .getTexCoordIndices (key, value, indices);

      return indices;
   },
   createMaterial (material)
   {
      const materials = [
         this .pbrMetallicRoughnessObject  .bind (this, material .pbrMetallicRoughness),
         this .pbrSpecularGlossinessObject .bind (this, material .extensions ?.KHR_materials_pbrSpecularGlossiness),
         this .pbrMetallicRoughnessObject  .bind (this, { }),
      ];

      for (const material of materials)
      {
         const materialNode = material ();

         if (materialNode)
            return materialNode;
      }
   },
   pbrMetallicRoughnessObject (pbrMetallicRoughness)
   {
      if (!(pbrMetallicRoughness instanceof Object))
         return null;

      const
         scene        = this .getScene (),
         materialNode = scene .createNode ("PhysicalMaterial", false);

      const
         baseColorFactor = new Color4 (),
         baseColor       = new Color3 ();

      if (this .vectorValue (pbrMetallicRoughness .baseColorFactor, baseColorFactor))
      {
         materialNode ._baseColor    = baseColor .set (... baseColorFactor);
         materialNode ._transparency = 1 - baseColorFactor .a;
      }

      materialNode ._metallic  = this .numberValue (pbrMetallicRoughness .metallicFactor,  1);
      materialNode ._roughness = this .numberValue (pbrMetallicRoughness .roughnessFactor, 1);

      materialNode ._baseTexture                     = this .textureInfo (pbrMetallicRoughness .baseColorTexture);
      materialNode ._baseTextureMapping              = this .textureMapping (pbrMetallicRoughness .baseColorTexture);
      materialNode ._metallicRoughnessTexture        = this .textureInfo (pbrMetallicRoughness .metallicRoughnessTexture);
      materialNode ._metallicRoughnessTextureMapping = this .textureMapping (pbrMetallicRoughness .metallicRoughnessTexture);

      pbrMetallicRoughness .pointers = [materialNode];

      return materialNode;
   },
   pbrSpecularGlossinessObject (pbrSpecularGlossiness)
   {
      if (!(pbrSpecularGlossiness instanceof Object))
         return null;

      const
         scene        = this .getScene (),
         materialNode = scene .createNode ("SpecularGlossinessMaterial", false);

      const
         diffuseFactor  = new Color4 (),
         diffuseColor   = new Color3 (),
         specularFactor = new Color3 ();

      if (this .vectorValue (pbrSpecularGlossiness .diffuseFactor, diffuseFactor))
      {
         materialNode ._diffuseColor = diffuseColor .set (... diffuseFactor);
         materialNode ._transparency = 1 - diffuseFactor .a;
      }

      materialNode ._diffuseTexture        = this .textureInfo (pbrSpecularGlossiness .diffuseTexture);
      materialNode ._diffuseTextureMapping = this .textureMapping (pbrSpecularGlossiness .diffuseTexture);

      if (this .vectorValue (pbrSpecularGlossiness .specularFactor, specularFactor))
         materialNode ._specularColor = specularFactor;
      else
         materialNode ._specularColor = Color3 .WHITE;

      materialNode ._glossiness = this .numberValue (pbrSpecularGlossiness .glossinessFactor, 1);

      materialNode ._specularGlossinessTexture        = this .textureInfo (pbrSpecularGlossiness .specularGlossinessTexture);
      materialNode ._specularGlossinessTextureMapping = this .textureMapping (pbrSpecularGlossiness .specularGlossinessTexture);

      pbrSpecularGlossiness .pointers = [materialNode];

      return materialNode;
   },
   occlusionTextureInfo (occlusionTexture, materialNode)
   {
      if (!(occlusionTexture instanceof Object))
         return null;

      materialNode ._occlusionStrength       = this .numberValue (occlusionTexture .strength, 1);
      materialNode ._occlusionTexture        = this .textureInfo (occlusionTexture);
      materialNode ._occlusionTextureMapping = this .textureMapping (occlusionTexture);

      occlusionTexture .pointers .push (materialNode);
   },
   normalTextureInfo (normalTexture, materialNode)
   {
      if (!(normalTexture instanceof Object))
         return null;

      materialNode ._normalScale          = this .numberValue (normalTexture .scale, 1);
      materialNode ._normalTexture        = this .textureInfo (normalTexture);
      materialNode ._normalTextureMapping = this .textureMapping (normalTexture);

      normalTexture .pointers .push (materialNode);
   },
   textureInfo (texture)
   {
      if (!(texture instanceof Object))
         return null;

      if (texture .extensions instanceof Object)
         texture .mapping = this .textureTransformObject (texture .extensions .KHR_texture_transform, texture .texCoord || 0);
      else
         texture .mapping = `TEXCOORD_${texture .texCoord || 0}`;

      texture .pointers = [ ];

      return this .textureObject (this .textures [texture .index]);
   },
   textureMapping (texture)
   {
      if (!(texture instanceof Object))
         return "";

      return texture .mapping;
   },
   materialExtensions (extensions, materialNode)
   {
      if (!(extensions instanceof Object))
         return;

      if (!materialNode .getType () .includes (X3DConstants .PhysicalMaterial))
         return;

      for (const [key, value] of Object .entries (extensions))
      {
         switch (key)
         {
            case "KHR_materials_anisotropy":
               this .khrMaterialsAnisotropyObject (value, materialNode);
               break;
            case "KHR_materials_clearcoat":
               this .khrMaterialsClearcoatObject (value, materialNode);
               break;
            case "KHR_materials_diffuse_transmission":
               this .khrMaterialsDiffuseTransmissionObject (value, materialNode);
               break;
            case "KHR_materials_dispersion":
               this .khrMaterialsDispersionObject (value, materialNode);
               break;
            case "KHR_materials_emissive_strength":
               this .khrMaterialsEmissiveStrengthObject (value, materialNode);
               break;
            case "KHR_materials_ior":
               this .khrMaterialsIorStrengthObject (value, materialNode);
               break;
            case "KHR_materials_iridescence":
               this .khrMaterialsIridescenceObject (value, materialNode);
               break;
            case "KHR_materials_retroreflection":
               this .khrMaterialsRetroreflectionObject (value, materialNode);
               break;
            case "KHR_materials_sheen":
               this .khrMaterialsSheenObject (value, materialNode);
               break;
            case "KHR_materials_specular":
               this .khrMaterialsSpecularObject (value, materialNode);
               break;
            case "KHR_materials_transmission":
               this .khrMaterialsTransmission (value, materialNode);
               break;
            case "KHR_materials_volume":
               this .khrMaterialsVolumeObject (value, materialNode);
               break;
            case "KHR_materials_scatter":
               this .khrMaterialsScatterObject (value, materialNode);
               break;
         }
      }
   },
   khrMaterialsAnisotropyObject (KHR_materials_anisotropy, materialNode)
   {
      if (!(KHR_materials_anisotropy instanceof Object))
         return;

      const extension = this .getScene () .createNode ("AnisotropyMaterialExtension", false);

      extension ._anisotropyStrength       = this .numberValue (KHR_materials_anisotropy .anisotropyStrength, 0);
      extension ._anisotropyRotation       = this .numberValue (KHR_materials_anisotropy .anisotropyRotation, 0);
      extension ._anisotropyTexture        = this .textureInfo (KHR_materials_anisotropy .anisotropyTexture);
      extension ._anisotropyTextureMapping = this .textureMapping (KHR_materials_anisotropy .anisotropyTexture);

      extension .setup ();

      KHR_materials_anisotropy .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsClearcoatObject (KHR_materials_clearcoat, materialNode)
   {
      if (!(KHR_materials_clearcoat instanceof Object))
         return;

      const extension = this .getScene () .createNode ("ClearcoatMaterialExtension", false);

      extension ._clearcoat               = this .numberValue (KHR_materials_clearcoat .clearcoatFactor, 0);
      extension ._clearcoatTexture        = this .textureInfo (KHR_materials_clearcoat .clearcoatTexture);
      extension ._clearcoatTextureMapping = this .textureMapping (KHR_materials_clearcoat .clearcoatTexture);

      extension ._clearcoatRoughness               = this .numberValue (KHR_materials_clearcoat .clearcoatRoughnessFactor, 0);
      extension ._clearcoatRoughnessTexture        = this .textureInfo (KHR_materials_clearcoat .clearcoatRoughnessTexture);
      extension ._clearcoatRoughnessTextureMapping = this .textureMapping (KHR_materials_clearcoat .clearcoatRoughnessTexture);

      extension ._clearcoatNormalTexture        = this .textureInfo (KHR_materials_clearcoat .clearcoatNormalTexture);
      extension ._clearcoatNormalTextureMapping = this .textureMapping (KHR_materials_clearcoat .clearcoatNormalTexture);

      extension .setup ();

      KHR_materials_clearcoat .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsDiffuseTransmissionObject (KHR_materials_diffuse_transmission, materialNode)
   {
      if (!(KHR_materials_diffuse_transmission instanceof Object))
         return;

      const extension = this .getScene () .createNode ("DiffuseTransmissionMaterialExtension", false);

      extension ._diffuseTransmission               = this .numberValue (KHR_materials_diffuse_transmission .diffuseTransmissionFactor, 0);
      extension ._diffuseTransmissionTexture        = this .textureInfo (KHR_materials_diffuse_transmission .diffuseTransmissionTexture);
      extension ._diffuseTransmissionTextureMapping = this .textureMapping (KHR_materials_diffuse_transmission .diffuseTransmissionTexture);

      const diffuseTransmissionColorFactor = new Color3 ();

      if (this .vectorValue (KHR_materials_diffuse_transmission .diffuseTransmissionColorFactor, diffuseTransmissionColorFactor))
         extension ._diffuseTransmissionColor = diffuseTransmissionColorFactor;

      extension ._diffuseTransmissionColorTexture        = this .textureInfo (KHR_materials_diffuse_transmission .diffuseTransmissionColorTexture);
      extension ._diffuseTransmissionColorTextureMapping = this .textureMapping (KHR_materials_diffuse_transmission .diffuseTransmissionColorTexture);

      extension .setup ();

      KHR_materials_diffuse_transmission .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsDispersionObject (KHR_materials_dispersion, materialNode)
   {
      if (!(KHR_materials_dispersion instanceof Object))
         return;

      const extension = this .getScene () .createNode ("DispersionMaterialExtension", false);

      extension ._dispersion = this .numberValue (KHR_materials_dispersion .dispersion, 0);

      extension .setup ();

      KHR_materials_dispersion .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsEmissiveStrengthObject (KHR_materials_emissive_strength, materialNode)
   {
      if (!(KHR_materials_emissive_strength instanceof Object))
         return;

      const extension = this .getScene () .createNode ("EmissiveStrengthMaterialExtension", false);

      extension ._emissiveStrength = this .numberValue (KHR_materials_emissive_strength .emissiveStrength, 1);

      extension .setup ();

      KHR_materials_emissive_strength .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsIorStrengthObject (KHR_materials_ior, materialNode)
   {
      const extension = this .getScene () .createNode ("IORMaterialExtension", false);

      extension ._indexOfRefraction = this .numberValue (KHR_materials_ior .ior, 1.5);

      extension .setup ();

      KHR_materials_ior .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsIridescenceObject (KHR_materials_iridescence, materialNode)
   {
      const extension = this .getScene () .createNode ("IridescenceMaterialExtension", false);

      extension ._iridescence                        = this .numberValue (KHR_materials_iridescence .iridescenceFactor, 0);
      extension ._iridescenceTexture                 = this .textureInfo (KHR_materials_iridescence .iridescenceTexture);
      extension ._iridescenceTextureMapping          = this .textureMapping (KHR_materials_iridescence .iridescenceTexture);
      extension ._iridescenceIndexOfRefraction       = this .numberValue (KHR_materials_iridescence .iridescenceIor, 1.3);
      extension ._iridescenceThicknessMinimum        = this .numberValue (KHR_materials_iridescence .iridescenceThicknessMinimum, 100);
      extension ._iridescenceThicknessMaximum        = this .numberValue (KHR_materials_iridescence .iridescenceThicknessMaximum, 400);
      extension ._iridescenceThicknessTexture        = this .textureInfo (KHR_materials_iridescence .iridescenceThicknessTexture);
      extension ._iridescenceThicknessTextureMapping = this .textureMapping (KHR_materials_iridescence .iridescenceThicknessTexture);

      extension .setup ();

      KHR_materials_iridescence .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsRetroreflectionObject (KHR_materials_retroreflection, materialNode)
   {
      if (!(KHR_materials_retroreflection instanceof Object))
         return;

      const extension = this .getScene () .createNode ("RetroreflectionMaterialExtension", false);

      extension ._retroreflection               = this .numberValue (KHR_materials_retroreflection .retroreflectionFactor, 0);
      extension ._retroreflectionTexture        = this .textureInfo (KHR_materials_retroreflection .retroreflectionTexture);
      extension ._retroreflectionTextureMapping = this .textureMapping (KHR_materials_retroreflection .retroreflectionTexture);

      extension .setup ();

      KHR_materials_retroreflection .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsSheenObject (KHR_materials_sheen, materialNode)
   {
      if (!(KHR_materials_sheen instanceof Object))
         return;

      const extension = this .getScene () .createNode ("SheenMaterialExtension", false);

      const sheenColorFactor = new Color3 ();

      if (this .vectorValue (KHR_materials_sheen .sheenColorFactor, sheenColorFactor))
         extension ._sheenColor = sheenColorFactor;

      extension ._sheenColorTexture        = this .textureInfo (KHR_materials_sheen .sheenColorTexture);
      extension ._sheenColorTextureMapping = this .textureMapping (KHR_materials_sheen .sheenColorTexture);

      extension ._sheenRoughness               = this .numberValue (KHR_materials_sheen .sheenRoughnessFactor, 0);
      extension ._sheenRoughnessTexture        = this .textureInfo (KHR_materials_sheen .sheenRoughnessTexture);
      extension ._sheenRoughnessTextureMapping = this .textureMapping (KHR_materials_sheen .sheenRoughnessTexture);

      extension .setup ();

      KHR_materials_sheen .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsSpecularObject (KHR_materials_specular, materialNode)
   {
      if (!(KHR_materials_specular instanceof Object))
         return;

      const extension = this .getScene () .createNode ("SpecularMaterialExtension", false);

      extension ._specular               = this .numberValue (KHR_materials_specular .specularFactor, 1);
      extension ._specularTexture        = this .textureInfo (KHR_materials_specular .specularTexture);
      extension ._specularTextureMapping = this .textureMapping (KHR_materials_specular .specularTexture);

      const specularColorFactor = new Vector3 ();

      if (this .vectorValue (KHR_materials_specular .specularColorFactor, specularColorFactor))
      {
         const
            specularStrength = Math .max (... specularColorFactor, 1),
            specularColor    = [... specularColorFactor .divide (specularStrength)];

         extension ._specularColor    = new Color3 (... specularColor);
         extension ._specularStrength = specularStrength;
      }

      extension ._specularColorTexture        = this .textureInfo (KHR_materials_specular .specularColorTexture);
      extension ._specularColorTextureMapping = this .textureMapping (KHR_materials_specular .specularColorTexture);

      extension .setup ();

      KHR_materials_specular .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsTransmission (KHR_materials_transmission, materialNode)
   {
      if (!(KHR_materials_transmission instanceof Object))
         return;

      const extension = this .getScene () .createNode ("TransmissionMaterialExtension", false);

      extension ._transmission               = this .numberValue (KHR_materials_transmission .transmissionFactor, 0);
      extension ._transmissionTexture        = this .textureInfo (KHR_materials_transmission .transmissionTexture);
      extension ._transmissionTextureMapping = this .textureMapping (KHR_materials_transmission .transmissionTexture);

      extension .setup ();

      KHR_materials_transmission .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsVolumeObject (KHR_materials_volume, materialNode)
   {
      const extension = this .getScene () .createNode ("VolumeMaterialExtension", false);

      extension ._thickness               = this .numberValue (KHR_materials_volume .thicknessFactor, 0);
      extension ._thicknessTexture        = this .textureInfo (KHR_materials_volume .thicknessTexture);
      extension ._thicknessTextureMapping = this .textureMapping (KHR_materials_volume .thicknessTexture);
      extension ._attenuationDistance     = this .numberValue (KHR_materials_volume .attenuationDistance, 0); // 0 means infinite distance.

      const attenuationColor = new Color3 ();

      if (this .vectorValue (KHR_materials_volume .attenuationColor, attenuationColor))
         extension ._attenuationColor = attenuationColor;

      extension .setup ();

      KHR_materials_volume .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsScatterObject (KHR_materials_scatter, materialNode)
   {
      if (!(KHR_materials_scatter instanceof Object))
         return;

      const extension = this .getScene () .createNode ("ScatterMaterialExtension", false);

      extension ._scatterStrength        = this .numberValue (KHR_materials_scatter .scatterStrengthFactor, 0);
      extension ._scatterStrengthTexture = this .textureInfo (KHR_materials_scatter .scatterStrengthTexture);
      extension ._scatterTextureMapping  = this .textureMapping (KHR_materials_scatter .scatterTexture);

      const multiscatterColor = new Color3 ();

      if (this .vectorValue (KHR_materials_scatter .multiscatterColorFactor, multiscatterColor))
         extension ._multiscatterColor = multiscatterColor;

      extension ._multiscatterColorTexture        = this .textureInfo (KHR_materials_scatter .multiscatterColorTexture);
      extension ._multiscatterColorTextureMapping = this .textureMapping (KHR_materials_scatter .multiscatterColorTexture);
      extension ._scatterAnisotropy               = this .numberValue (KHR_materials_scatter .scatterAnisotropy, 0);

      extension .setup ();

      KHR_materials_scatter .pointers = [extension];

      materialNode ._extensions .push (extension);
   },
   khrMaterialsUnlitObject (KHR_materials_unlit, materialNode)
   {
      if (!KHR_materials_unlit)
         return materialNode;

      const unlitMaterialNode = this .getScene () .createNode ("UnlitMaterial", false);

      unlitMaterialNode ._emissiveColor          = materialNode ._baseColor;
      unlitMaterialNode ._emissiveTextureMapping = materialNode ._baseTextureMapping;
      unlitMaterialNode ._emissiveTexture        = materialNode ._baseTexture;
      unlitMaterialNode ._normalScale            = materialNode ._normalScale;
      unlitMaterialNode ._normalTextureMapping   = materialNode ._normalTextureMapping;
      unlitMaterialNode ._normalTexture          = materialNode ._normalTexture;
      unlitMaterialNode ._transparency           = materialNode ._transparency;

      unlitMaterialNode .setup ();

      materialNode .dispose ();

      return unlitMaterialNode;
   },
   textureTransformObject: (() =>
   {
      const
         matrix   = new Matrix4 (),
         vector   = new Vector3 (),
         rotation = new Rotation4 ();

      return function (KHR_texture_transform, texCoord)
      {
         if (!(KHR_texture_transform instanceof Object))
            return;

         if (!this .extensions .has ("KHR_texture_transform"))
            return;

         texCoord = KHR_texture_transform .texCoord ?? texCoord;

         const
            translation = new Vector2 (),
            scale       = new Vector2 (1);

         // Reset matrix.
         matrix .set ();

         // Flip Y
         matrix .scale (vector .set (1, -1, 1));
         matrix .translate (vector .set (0, -1, 0));

         if (this .vectorValue (KHR_texture_transform .offset, translation))
            matrix .translate (vector .set (... translation, 0));

         const angle = this .numberValue (KHR_texture_transform .rotation, 0);

         matrix .rotate (rotation .set (0, 0, -1, angle));

         if (this .vectorValue (KHR_texture_transform .scale, scale))
            matrix .scale (vector .set (... scale, 1));

         // Check for existing node, but does not work if there are pointers.

         // const existing = this .textureTransformNodes
         //    .find (node => this .texCoordOfNode .get (node) === texCoord && node ._matrix .getValue () .equals (matrix));

         // if (existing)
         // {
         //    Object .defineProperty (KHR_texture_transform, "pointers",
         //    {
         //       get: () =>
         //       {
         //          return this .texCoordExtensionOfNode .get (existing);
         //       },
         //       configurable: true,
         //    });

         //    return existing ._mapping .getValue ();
         // }

         // Create new TextureTransformMatrix3D.

         const
            scene                = this .getScene (),
            textureTransformNode = scene .createNode ("TextureTransformMatrix3D", false),
            mapping              = `TEXCOORD_${this .texCoordIndex + this .textureTransformNodes .length + 1}`;

         textureTransformNode ._mapping = mapping;
         textureTransformNode ._matrix  = matrix;

         textureTransformNode .setup ();

         this .textureTransformNodes .push (textureTransformNode);
         this .texCoordMappings .set (mapping, texCoord);
         this .texCoordOfNode .set (textureTransformNode, texCoord);
         this .texCoordExtensionOfNode .set (textureTransformNode, KHR_texture_transform);

         Object .defineProperty (KHR_texture_transform, "pointers",
         {
            get: () =>
            {
               const scriptNode = scene .createNode ("Script", false);

               scriptNode .addUserDefinedField (X3DConstants .inputOutput, "translation",   new Fields .SFVec2f (... translation));
               scriptNode .addUserDefinedField (X3DConstants .inputOutput, "rotation",      new Fields .SFFloat (angle));
               scriptNode .addUserDefinedField (X3DConstants .inputOutput, "scale",         new Fields .SFVec2f (... scale));
               scriptNode .addUserDefinedField (X3DConstants .outputOnly,  "value_changed", new Fields .SFMatrix4f ());

               scriptNode ._url = [/* js */ `ecmascript:

const m = new SFMatrix3f ();

function eventsProcessed ()
{
   m .setTransform (translation, -rotation, scale);

   // m' = m * flipY

   value_changed [0]  = m [0];
   value_changed [1]  = -m [1] + m [2];
   value_changed [4]  = m [3];
   value_changed [5]  = -m [4] + m [5];
   value_changed [12] = m [6];
   value_changed [13] = -m [7] + m [8];
}
`];

               scriptNode .setup ();

               scene .addNamedNode (scene .getUniqueName ("CombineTextureMatrixScript"), scriptNode);
               scene .addRoute (scriptNode, "value_changed", textureTransformNode, "set_matrix");

               this .animationScripts .push (scriptNode);
               this .pointersProxies  .push (scriptNode);

               Object .defineProperty (KHR_texture_transform, "pointers", { value: [scriptNode] });

               return [scriptNode];
            },
            configurable: true,
         });

         return mapping;
      };
   })(),
   meshesArray (meshes)
   {
      if (!Array .isArray (meshes))
         return this .meshes = [ ];

      this .meshes = meshes;
   },
   meshObject (mesh, skin, weights, EXT_mesh_gpu_instancing, pointers)
   {
      if (!(mesh instanceof Object))
         return [ ];

      // meshNodes are Shape, InstancedShape, Switch from variants, or GaussianSplats nodes.
      const meshNodes = this .primitivesArray (mesh, weights, skin, EXT_mesh_gpu_instancing);

      // Add node pointers.

      const targetNodes = meshNodes
         .map (meshNode => meshNode .getGeometry ?.() .getTargets ())
         .filter (node => node);

      this .nodePointers (weights ?? mesh .weights, targetNodes, pointers);

      return meshNodes;
   },
   nodePointers (weights, targetNodes, pointers)
   {
      const
         scene       = this .getScene (),
         weightsNode = scene .createNode ("MetadataFloat", false);

      weightsNode ._name  = "weights";
      weightsNode ._value = weights ?? [ ];
      weightsNode .setup ();

      scene .addNamedNode (scene .getUniqueName ("Weights"), weightsNode);

      pointers .push (weightsNode);
      this .pointersProxies .push (weightsNode);

      for (const targetsNode of targetNodes)
         scene .addRoute (weightsNode, "value", targetsNode, "weights");
   },
   primitivesArray ({ name, primitives, weights, extras }, nodeWeights, skin, EXT_mesh_gpu_instancing)
   {
      if (!Array .isArray (primitives))
         return [ ];

      const meshNodes = primitives .map ((primitive, index) =>
      {
         return this .primitiveObject (index, name, primitive, nodeWeights ?? weights, skin, EXT_mesh_gpu_instancing, extras);
      });

      return meshNodes;
   },
   primitiveObject (index, meshName, primitive, weights, skin, EXT_mesh_gpu_instancing, extras)
   {
      if (!(primitive instanceof Object))
         return;

      if (primitive .meshNode && !primitive .targets && !EXT_mesh_gpu_instancing)
      {
         this .attributesJointsArray (skin, primitive .attributes ?.JOINTS, primitive .attributes ?.WEIGHTS);

         return primitive .meshNode;
      }

      this .attributesObject (primitive .attributes);

      if (primitive .extensions ?.KHR_gaussian_splatting)
         return this .khrGaussianSplatting (primitive);

      if (!primitive .x_ite)
      {
         primitive .x_ite    = true;
         primitive .indices  = this .accessors [primitive .indices];
         primitive .material = this .materials [primitive .material];
      }

      this .primitiveExtensionsObject (primitive .extensions, primitive);
      this .attributesJointsArray (skin, primitive .attributes ?.JOINTS, primitive .attributes ?.WEIGHTS);

      const
         shapeNode    = this .createShape (primitive, weights, skin, EXT_mesh_gpu_instancing, extras),
         variantsNode = this .khrMaterialsVariantsExtension (primitive .extensions ?.KHR_materials_variants, shapeNode),
         meshNode     = variantsNode ?? shapeNode;

      const
         scene = this .getScene (),
         name  = this .sanitizeName (meshName);

      if (name)
      {
         scene .addNamedNode (scene .getUniqueName (name), meshNode);

         const geometryNode = shapeNode .getGeometry ();

         if (!geometryNode .getName ())
            scene .addNamedNode (scene .getUniqueName (`${name}-Mesh-${index}`), geometryNode);
      }

      if (!primitive .targets)
         primitive .meshNode = meshNode;

      return meshNode;
   },
   khrGaussianSplatting (primitive)
   {
      const
         scene                  = this .getScene (),
         gaussianSplats         = scene .createNode ("GaussianSplats", false),
         KHR_gaussian_splatting = primitive .extensions ?.KHR_gaussian_splatting,
         attributes             = primitive .attributes;

      gaussianSplats ._colorSpace = String (KHR_gaussian_splatting ?.colorSpace ?? "SRGB_REC709_DISPLAY") .toUpperCase ();

      gaussianSplats ._positions    = attributes ?.POSITION ?.array ?? [ ];
      gaussianSplats ._orientations = attributes ?.["KHR_gaussian_splatting:ROTATION"] ?.array ?? [ ];
      gaussianSplats ._scales       = attributes ?.["KHR_gaussian_splatting:SCALE"]    ?.array ?? [ ];
      gaussianSplats ._opacities    = attributes ?.["KHR_gaussian_splatting:OPACITY"]  ?.array ?? [ ];

      // Degrees 0,1,2,3

      for (const [degree, coefs] of [1, 3, 5, 7] .entries ())
      {
         for (let coef = 0; coef < coefs; ++ coef)
         {
            const
               field = gaussianSplats .getField (`sphericalHarmonicsDegree${degree}Coef${coef}`),
               value = attributes ?.[`KHR_gaussian_splatting:SH_DEGREE_${degree}_COEF_${coef}`] ?.array ?? [ ];

            field .setValue (value);
         }
      }

      // Bounding Box

      const
         min    = new Vector3 (),
         max    = new Vector3 (),
         hasMin = this .vectorValue (attributes ?.POSITION ?.min, min),
         hasMax = this .vectorValue (attributes ?.POSITION ?.max, max);

      if (hasMin && hasMax)
      {
         gaussianSplats ._bboxSize   = max .copy () .subtract (min),
         gaussianSplats ._bboxCenter = min .copy () .add (max) .divide (2);
      }

      gaussianSplats .setup ();

      return primitive .meshNode = gaussianSplats;
   },
   attributesObject (attributes)
   {
      if (!(attributes instanceof Object))
         return;

      if (attributes .x_ite)
         return;

      const entries = Object .entries (attributes);

      attributes .x_ite    = true;
      attributes .TEXCOORD = [ ];
      attributes .COLOR    = [ ];
      attributes .JOINTS   = [ ];
      attributes .WEIGHTS  = [ ];

      for (const [key, accessorIndex] of entries)
      {
         attributes [key] = this .accessors [accessorIndex];

         const match = key .match (/^(\w+)_(\d+)$/);

         if (!match)
            continue;

         switch (match [1])
         {
            case "COLOR":
               // Only first color is used.
               attributes .COLOR .push (attributes [key]);
               break;
            case "TEXCOORD":
            case "JOINTS":
            case "WEIGHTS":
               attributes [match [1]] [match [2]] = attributes [key];
               break;
         }
      }
   },
   attributesJointsArray (skin, joints_n, weights_n)
   {
      if (!(skin instanceof Object))
         return;

      if (!Array .isArray (joints_n))
         return;

      if (!Array .isArray (weights_n))
         return;

      this .normalizeWeights (weights_n);

      for (const [i, joint] of joints_n .entries ())
         this .attributesJointsObject (skin, joint, weights_n [i]);
   },
   normalizeWeights (weights_n)
   {
      const sums = [ ];

      for (const weights of weights_n)
      {
         if (weights ?.type !== "VEC4")
            continue;

         const
            weightsArray = weights .array,
            numWeights   = weightsArray .length;

         for (let i = 0, s = 0; i < numWeights; i += 4, ++ s)
         {
            const
               w0  = weightsArray [i],
               w1  = weightsArray [i + 1],
               w2  = weightsArray [i + 2],
               w3  = weightsArray [i + 3],
               sum = w0 + w1 + w2 + w3;

            sums [s] = (sums [s] ?? 0) + sum;
         }
      }

      for (const weights of weights_n)
      {
         if (weights ?.type !== "VEC4")
            continue;

         const
            weightsArray = weights .array,
            numWeights   = weightsArray .length;

         for (let i = 0, s = 0; i < numWeights; i += 4, ++ s)
         {
            const sum = sums [s];

            weightsArray [i]     /= sum;
            weightsArray [i + 1] /= sum;
            weightsArray [i + 2] /= sum;
            weightsArray [i + 3] /= sum;
         }
      }
   },
   attributesJointsObject (skin, joints, weights)
   {
      if (joints ?.type !== "VEC4")
         return;

      if (weights ?.type !== "VEC4")
         return;

      const
         start        = skin .sharedNodes .coordinateNode ?._point .length ?? 0,
         jointsArray  = joints .array,
         weightsArray = weights .array,
         numPoints    = jointsArray .length / 4;

      for (let p = 0; p < numPoints; ++ p)
      {
         for (let i = 0; i < 4; ++ i)
         {
            const
               j = p * 4 + i,
               w = weightsArray [j];

            if (w === 0)
               continue;

            const
               index     = skin .joints [jointsArray [j]],
               jointNode = this .nodes [index] ?.transformNode;

            if (jointNode ?.getType () .at (-1) !== X3DConstants .HAnimJoint)
               continue;

            jointNode ._skinCoordIndex  .push (p + start);
            jointNode ._skinCoordWeight .push (w);
         }
      }
   },
   skinGeometry (geometryNode, skin)
   {
      if (!geometryNode)
         return;

      if (!(skin instanceof Object))
         return;

      const
         colorNode             = geometryNode ._color ?.getValue (),
         textureCoordinateNode = geometryNode ._texCoord ?.getValue (),
         tangentNode           = geometryNode ._tangent ?.getValue (),
         normalNode            = geometryNode ._normal ?.getValue (),
         coordinateNode        = geometryNode ._coord ?.getValue (),
         sharedNodes           = skin .sharedNodes,
         start                 = sharedNodes .coordinateNode ?._point .length ?? 0;

      geometryNode ._coordIndex &&= geometryNode ._coordIndex
         .shrinkToFit ()
         .map (index => index < 0 ? -1 : start + index);

      geometryNode ._index &&= geometryNode ._index
         .shrinkToFit ()
         .map (index => index < 0 ? -1 : start + index);

      function addPadding (field, start)
      {
         const padding = field .create ();

         padding .length = start;

         field .assign (padding .concat (field));
      }

      if (colorNode)
      {
         // TODO: Handle different color types.

         const skinColorNode = sharedNodes .colorNode;

         if (skinColorNode)
         {
            if (colorNode .getType () .at (-1) === skinColorNode .getType () .at (-1))
            {
               skinColorNode ._color .length = start;
               skinColorNode ._color         = skinColorNode ._color .concat (colorNode ._color);

               geometryNode ._color = skinColorNode;
            }
         }
         else
         {
            if (start)
               addPadding (colorNode ._color, start);

            sharedNodes .colorNode = colorNode;
         }
      }

      if (textureCoordinateNode)
      {
         switch (textureCoordinateNode .getType () .at (-1))
         {
            case X3DConstants .TextureCoordinate:
            {
               const skinTextureCoordinateNode = sharedNodes [textureCoordinateNode ._mapping .getValue ()];

               if (skinTextureCoordinateNode)
               {
                  skinTextureCoordinateNode ._point .length = start;
                  skinTextureCoordinateNode ._point         = skinTextureCoordinateNode ._point .concat (textureCoordinateNode ._point);

                  geometryNode ._texCoord = skinTextureCoordinateNode;
               }
               else
               {
                  if (start)
                     addPadding (textureCoordinateNode ._point, start);

                  sharedNodes [textureCoordinateNode ._mapping .getValue ()] = textureCoordinateNode;
               }

               break;
            }
            case X3DConstants .MultiTextureCoordinate:
            {
               for (const [i, texCoordNode] of textureCoordinateNode ._texCoord .entries ())
               {
                  const skinTextureCoordinateNode = sharedNodes [texCoordNode .mapping];

                  if (skinTextureCoordinateNode)
                  {
                     skinTextureCoordinateNode ._point .length = start;
                     skinTextureCoordinateNode ._point         = skinTextureCoordinateNode ._point .concat (texCoordNode .point);

                     textureCoordinateNode ._texCoord [i] = skinTextureCoordinateNode;
                  }
                  else
                  {
                     if (start)
                        addPadding (texCoordNode .point, start);

                     sharedNodes [texCoordNode .mapping] = texCoordNode .getValue ();
                  }
               }

               break;
            }
         }
      }

      if (tangentNode)
      {
         const skinTangentNode = sharedNodes .tangentNode;

         if (skinTangentNode)
         {
            skinTangentNode ._vector .length = start;
            skinTangentNode ._vector         = skinTangentNode ._vector .concat (tangentNode ._vector);

            geometryNode ._tangent = skinTangentNode;
         }
         else
         {
            if (start)
               addPadding (tangentNode ._vector, start);

            sharedNodes .tangentNode = tangentNode;
         }
      }

      if (normalNode)
      {
         const skinNormalNode = sharedNodes .normalNode;

         if (skinNormalNode)
         {
            skinNormalNode ._vector .length = start;
            skinNormalNode ._vector         = skinNormalNode ._vector .concat (normalNode ._vector);

            geometryNode ._normal = skinNormalNode;
         }
         else
         {
            if (start)
               addPadding (normalNode ._vector, start);

            sharedNodes .normalNode = normalNode;
         }
      }

      if (coordinateNode)
      {
         const skinCoordinateNode = sharedNodes .coordinateNode;

         if (skinCoordinateNode)
         {
            skinCoordinateNode ._point = skinCoordinateNode ._point .concat (coordinateNode ._point);

            geometryNode ._coord = skinCoordinateNode;
         }
         else
         {
            sharedNodes .coordinateNode = coordinateNode;
         }
      }
   },
   primitiveExtensionsObject (extensions, primitive)
   {
      if (!(extensions instanceof Object))
         return;

      for (const [key, value] of Object .entries (extensions))
      {
         switch (key)
         {
            case "KHR_draco_mesh_compression":
               this .khrDracoMeshCompressionObject (value, primitive);
               break;
         }
      }
   },
   khrDracoMeshCompressionObject (draco, primitive)
   {
      if (!(draco instanceof Object))
         return;

      if (!this .draco)
         return;

      function indicesCallback (value)
      {
         Object .defineProperty (primitive .indices, "array", { value });
      }

      function attributeCallback (key, value)
      {
         if (attributes [key])
            Object .defineProperty (attributes [key], "array", { value });
      }

      const
         attributes = primitive .attributes,
         dataView   = new Uint8Array (this .bufferViews [draco .bufferView] .getBuffer ());

      this .dracoDecodeMesh (this .draco, dataView, draco .attributes, indicesCallback, attributeCallback);
   },
   dracoDecodeMesh (draco, dataView, attributes, indicesCallback, attributeCallback)
   {
      const
         buffer  = new draco .DecoderBuffer (),
         decoder = new draco .Decoder ();

      buffer .Init (dataView, dataView .byteLength);

      let geometry, status;

      try
      {
         const type = decoder .GetEncodedGeometryType (buffer);

         switch (type)
         {
            case draco .TRIANGULAR_MESH:
               geometry = new draco .Mesh ();
               status   = decoder .DecodeBufferToMesh (buffer, geometry);
               break;
            case draco .POINT_CLOUD:
               geometry = new draco .PointCloud ();
               status   = decoder .DecodeBufferToPointCloud (buffer, geometry);
               break;
            default:
               throw new Error (`Invalid geometry type ${type}.`);
         }

         if (!status .ok () || !geometry .ptr)
            throw new Error (status .error_msg ());

         if (type === draco .TRIANGULAR_MESH)
         {
            const
               numFaces   = geometry .num_faces (),
               numIndices = numFaces * 3,
               byteLength = numIndices * 4,
               ptr        = draco ._malloc (byteLength);

            try
            {
               const indices = new Uint32Array (numIndices);

               decoder .GetTrianglesUInt32Array (geometry, byteLength, ptr);

               indices .set (new Uint32Array (draco .HEAPF32 .buffer, ptr, numIndices));

               indicesCallback (indices);
            }
            finally
            {
               draco ._free (ptr);
            }
         }

         for (const [key, index] of Object .entries (attributes))
         {
            const
               attribute     = decoder .GetAttributeByUniqueId (geometry, index),
               numComponents = attribute .num_components (),
               numPoints     = geometry .num_points (),
               numValues     = numPoints * numComponents,
               byteLength    = numValues * Float32Array .BYTES_PER_ELEMENT,
               ptr           = draco ._malloc (byteLength);

            try
            {
               const array = new Float32Array (numValues);

               decoder .GetAttributeDataArrayForAllPoints (geometry, attribute, draco .DT_FLOAT32, byteLength, ptr);

               array .set (new Float32Array (draco .HEAPF32 .buffer, ptr, numValues));

               attributeCallback (key, array);
            }
            finally
            {
               draco ._free (ptr);
            }
         }
      }
      finally
      {
         if (geometry)
            draco .destroy (geometry);

         draco .destroy (decoder);
         draco .destroy (buffer);
      }
   },
   khrMaterialsVariantsExtension (KHR_materials_variants, shapeNode)
   {
      // https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_variants/README.md

      if (!this .materialVariants)
         return;

      if (!(KHR_materials_variants instanceof Object))
         return;

      const mappings = KHR_materials_variants .mappings;

      if (!Array .isArray (mappings))
         return;

      if (!mappings .length)
         return;

      const
         scene        = this .getScene (),
         variantsNode = scene .createNode ("Switch", false);

      for (const mapping of mappings)
         this .khrMaterialsVariantsObjectMapping (mapping, shapeNode, variantsNode);

      variantsNode ._whichChoice = this .materialVariants .length;

      if (!variantsNode ._children .length)
         return;

      // Last child ist default material.
      variantsNode ._children [this .materialVariants .length] = shapeNode;

      // Fall back to default material if no active variant.
      for (const i of variantsNode ._children .keys ())
         variantsNode ._children [i] ??= shapeNode;

      variantsNode .setup ();

      this .materialVariantNodes .push (variantsNode);

      KHR_materials_variants .pointers = [variantsNode];

      return variantsNode;
   },
   khrMaterialsVariantsObjectMapping (mapping, shapeNode, variantsNode)
   {
      if (!(mapping instanceof Object))
         return;

      mapping .material = this .materials [mapping .material];

      if (!mapping .material)
         return;

      if (!Array .isArray (mapping .variants))
         return;

      for (const variant of mapping .variants)
      {
         const
            scene          = this .getScene (),
            variantNode    = this .getScene () .createNode ("Shape", false),
            appearanceNode = this .materialObject (mapping),
            name           = this .sanitizeName (this .materialVariants [variant] ?.name ?? "");

         if (name)
            scene .addNamedNode (scene .getUniqueName (name), variantNode);

         variantNode ._appearance = appearanceNode;
         variantNode ._geometry   = shapeNode ._geometry;

         variantNode .setup ();

         variantsNode ._children [variant] = variantNode;
      }
   },
   camerasArray (cameras)
   {
      if (!Array .isArray (cameras))
         return;

      this .cameras = cameras;
   },
   cameraObject (index)
   {
      const camera = this .cameras ?.[index];

      if (!(camera instanceof Object))
         return null;

      if (camera .node !== undefined)
         return camera .node;

      const viewpointNode = this .cameraType (camera);

      if (!viewpointNode)
         return camera .node = null;

      const
         scene = this .getScene (),
         name  = this .sanitizeName (camera .name);

      // Name

      if (name)
      {
         scene .addNamedNode    (scene .getUniqueName       (name), viewpointNode);
         scene .addExportedNode (scene .getUniqueExportName (name), viewpointNode);
      }

      viewpointNode ._description = this .description (camera .name || `Viewpoint ${index + 1}`);
      viewpointNode ._position    = Vector3 .ZERO;

      camera .pointers = [viewpointNode];
      camera .node     = viewpointNode;

      return camera;
   },
   cameraType (camera)
   {
      switch (camera .type)
      {
         case "orthographic":
            return this .orthographicCamera (camera .orthographic);
         case "perspective":
            return this .perspectiveCamera (camera .perspective);
         default:
            return null;
      }
   },
   orthographicCamera (camera)
   {
      if (!(camera instanceof Object))
         return null;

      const
         scene         = this .getScene (),
         viewpointNode = scene .createNode ("OrthoViewpoint", false),
         xmag          = typeof camera .xmag === "number" ? camera .xmag : 1,
         ymag          = typeof camera .ymag === "number" ? camera .ymag : 1;

      viewpointNode ._fieldOfView [0] = -xmag;
      viewpointNode ._fieldOfView [1] = -ymag;
      viewpointNode ._fieldOfView [2] =  xmag;
      viewpointNode ._fieldOfView [3] =  ymag;

      if (typeof camera .znear === "number")
         viewpointNode ._nearDistance = camera .znear;

      if (typeof camera .zfar === "number")
         viewpointNode ._farDistance = camera .zfar;

      viewpointNode .setup ();

      Object .defineProperty (camera, "pointers",
      {
         get: () =>
         {
            const scriptNode = scene .createNode ("Script", false);

            scriptNode .addUserDefinedField (X3DConstants .inputOutput, "xmag",          new Fields .SFFloat (xmag));
            scriptNode .addUserDefinedField (X3DConstants .inputOutput, "ymag",          new Fields .SFFloat (ymag));
            scriptNode .addUserDefinedField (X3DConstants .outputOnly,  "value_changed", new Fields .MFFloat ());

            scriptNode ._url = [/* js */ `ecmascript:

function eventsProcessed ()
{
   value_changed [0] = -xmag;
   value_changed [1] = -ymag;
   value_changed [2] =  xmag;
   value_changed [3] =  ymag;
}
`];

            scriptNode .setup ();

            scene .addNamedNode (scene .getUniqueName ("CombineFieldOfViewScript"), scriptNode);
            scene .addRoute (scriptNode, "value_changed", viewpointNode, "set_fieldOfView");

            this .animationScripts .push (scriptNode);
            this .pointersProxies  .push (scriptNode);

            Object .defineProperty (camera, "pointers", { value: [viewpointNode, scriptNode] });

            return [viewpointNode, scriptNode];
         },
         configurable: true,
      });

      return viewpointNode;
   },
   perspectiveCamera (camera)
   {
      if (!(camera instanceof Object))
         return null;

      const
         scene         = this .getScene (),
         viewpointNode = scene .createNode ("Viewpoint", false);

      if (typeof camera .yfov === "number")
         viewpointNode ._fieldOfView = camera .yfov;

      if (typeof camera .znear === "number")
         viewpointNode ._nearDistance = camera .znear;

      if (typeof camera .zfar === "number")
         viewpointNode ._farDistance = camera .zfar;

      viewpointNode .setup ();

      return viewpointNode;
   },
   externalAsset (index)
   {
      const externalAsset = this .input .externalAssets ?.[index];

      if (!(externalAsset instanceof Object))
         return;

      if (externalAsset .node)
         return externalAsset;

      const file = this .files ?.[externalAsset .file];

      if (!(file instanceof Object))
         return;

      const
         scene      = this .getScene (),
         inlineNode = scene .createNode ("Inline", false),
         name       = this .sanitizeName (externalAsset .name);

      inlineNode ._description = this .description (externalAsset .name);
      inlineNode ._url         = [file .uri];

      inlineNode .setup ();

      // Name

      if (name)
         scene .addNamedNode (scene .getUniqueName (name), inlineNode);

      externalAsset .node = inlineNode;

      return externalAsset;
   },
   nodesArray (nodes)
   {
      if (!Array .isArray (nodes))
         return this .nodes = [ ];

      this .nodes = nodes .map ((node, index) => this .nodeObject (node, index));

      // 1. Replace skeleton nodes with humanoid.
      // 2. Add children.

      this .nodes .forEach (node => this .nodeSkeleton (node));
      this .nodes .forEach ((node, index) => this .nodeChildren (node, index));
   },
   nodeObject (node, index)
   {
      if (!(node instanceof Object))
         return { };

      if (node .transformNode)
         return node;

      // Create Transform or HAnimJoint.

      const
         scene         = this .getScene (),
         typeName      = this .joints .has (index) ? "HAnimJoint" : "Transform",
         transformNode = scene .createNode (typeName, false);

      node .transformNode = transformNode;
      node .childNode     = transformNode;
      node .pointers      = [transformNode];

      return node;
   },
   nodeSkeleton (node)
   {
      const skin = this .skins [node .skin];

      if (!skin)
         return;

      const
         skeletons    = skin .skeleton .map (index => this .nodes [index]) .filter (node => node),
         humanoidNode = skin .humanoidNode,
         childNode    = skin .childNode;

      node .transformNode = childNode;

      for (const skeleton of skeletons)
      {
         skeleton .humanoidNode = humanoidNode;
         skeleton .childNode    = childNode;

         // Only make the first skeleton node a HAnimHumanoid node.
         break;
      }
   },
   nodeChildren: (() =>
   {
      const
         translation      = new Vector3 (),
         rotation         = new Rotation4 (),
         scale            = new Vector3 (),
         scaleOrientation = new Rotation4 (),
         quaternion       = new Quaternion (),
         matrix           = new Matrix4 ();

      return function (node, index)
      {
         const
            scene         = this .getScene (),
            skin          = this .skins [node .skin],
            transformNode = node .transformNode,
            name          = this .sanitizeName (node .name);

         // Name

         if (name && !skin)
         {
            scene .addNamedNode (scene .getUniqueName (name), transformNode);

            if (transformNode .getType () .at (-1) === X3DConstants .HAnimJoint)
               transformNode ._name = node .name;
         }

         // Add camera.

         node .camera = this .cameraObject (node .camera);

         const viewpointNode = node .camera ?.node;

         if (viewpointNode)
            transformNode ._children .push (viewpointNode);

         // Handle extensions.

         this .nodeExtensions (node, index);

         // Handle external assets.

         node .externalAsset = this .externalAsset (node .externalAsset);

         const inlineNode = node .externalAsset ?.node;

         if (inlineNode)
            transformNode ._children .push (inlineNode);

         // Add child nodes.

         let children = this .nodeChildrenArray (node .children);

         if (transformNode .getType () .at (-1) === X3DConstants .HAnimJoint)
         {
            // Add a HAnimSegment if there are recursive skeletons or Transform nodes as children.

            children = children .map (childNode =>
            {
               if (childNode .getType () .includes (X3DConstants .X3DGroupingNode))
               {
                  return childNode;
               }
               else
               {
                  const groupNode = scene .createNode ("Group", false);

                  groupNode ._children .push (childNode);

                  groupNode .setup ();

                  return groupNode;
               }
            });
         }

         transformNode ._children .push (... children);

         // Add mesh nodes.

         const
            EXT_mesh_gpu_instancing = node .extensions ?.EXT_mesh_gpu_instancing,
            meshNodes               = this .meshObject (this .meshes [node .mesh], skin, node .weights, EXT_mesh_gpu_instancing, node .pointers);

         if (skin)
         {
            skin .name ??= node .name;

            const humanoidNode = skin .humanoidNode;

            if (meshNodes .length)
            {
               humanoidNode ._skinNormal = meshNodes [0] ._geometry .normal;
               humanoidNode ._skinCoord  = meshNodes [0] ._geometry .coord;

               humanoidNode ._skin .push (... meshNodes);
            }
         }
         else
         {
            // Set transformation matrix.

            if (this .vectorValue (node .matrix, matrix))
            {
               matrix .getTransform (translation, rotation, scale, scaleOrientation);

               transformNode ._translation      = translation;
               transformNode ._rotation         = rotation;
               transformNode ._scale            = scale;
               transformNode ._scaleOrientation = scaleOrientation;
            }
            else
            {
               if (this .vectorValue (node .translation, translation))
                  transformNode ._translation = translation;

               if (this .vectorValue (node .rotation, quaternion))
                  transformNode ._rotation = rotation .setQuaternion (quaternion);

               if (this .vectorValue (node .scale, scale))
                  transformNode ._scale = scale;
            }

            // Add mesh nodes.

            transformNode ._children .push (... meshNodes);

            transformNode .setup ();
         }
      };
   })(),
   nodeExtensions (node)
   {
      if (!(node .extensions instanceof Object))
         return;

      for (const [key, extension] of Object .entries (node .extensions))
      {
         if (!(extension instanceof Object))
            continue;

         switch (key)
         {
            case "KHR_lights_punctual":
            {
               // https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_lights_punctual

               const lightNode = this .lightObject (extension);

               if (!lightNode)
                  break;

               node .transformNode ._children .push (lightNode);
               break;
            }
            case "KHR_node_hoverability":
            {
               // https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_node_hoverability

               const
                  scene         = this .getScene (),
                  extensionNode = scene .createNode ("HoverabilityExtension", false);

               extensionNode ._hoverable = extension .hoverable ?? true;
               extensionNode .setup ();

               node .transformNode ._children .push (extensionNode);

               extension .pointers = [extensionNode];
               break;
            }
            case "KHR_node_selectability":
            {
               // https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_node_selectability

               const
                  scene         = this .getScene (),
                  extensionNode = scene .createNode ("SelectabilityExtension", false);

               extensionNode ._selectable = extension .selectable ?? true;
               extensionNode .setup ();

               node .transformNode ._children .push (extensionNode);

               extension .pointers = [extensionNode];
               break;
            }
            case "KHR_node_visibility":
            {
               // https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_node_visibility

               extension .pointers           = [node .transformNode];
               node .transformNode ._visible = extension .visible ?? node .visible ?? true;
               break;
            }
         }
      }
   },
   nodeChildrenArray (children)
   {
      if (!Array .isArray (children))
         return [ ];

      const nodes = Array .from (new Set (children
         .map (index => this .nodes [index])
         .filter (node => node ?.skin === undefined)
         .map (node => node ?.childNode)
         .filter (node => node)
      ));

      return nodes;
   },
   skinsArray (skins, nodes)
   {
      if (!(Array .isArray (skins) && Array .isArray (nodes)))
         return this .skins = [ ];

      this .skins = skins;

      for (const [i, skin] of skins .entries ())
         this .skinObject (i, skin, nodes);
   },
   skinObject (index, skin, nodes)
   {
      if (!(skin instanceof Object))
         return;

      const
         scene    = this .getScene (),
         skeleton = skin .skeleton;

      if (this .behavior)
      {
         const
            skeletonNode = scene .createNode ("MetadataInteger", false),
            jointsNode   = scene .createNode ("MetadataInteger", false);

         // Create a MetadataInteger for KHR_interactivity pointers.

         skeletonNode ._name  = "skeleton";
         skeletonNode ._value = [skeleton ?? -1];
         skeletonNode .setup ();

         scene .addNamedNode (scene .getUniqueName ("Skeleton"), skeletonNode);

         jointsNode ._name  = "joints";
         jointsNode ._value = Array .isArray (skin .joints) ? skin .joints : [ ];
         jointsNode .setup ();

         scene .addNamedNode (scene .getUniqueName ("Joints"), jointsNode);

         skin .pointers = [skeletonNode, jointsNode];
      }

      // Prepare skin.

      skin .joints              = this .jointsArray (skin .joints, nodes .some (node => node .skin === index));
      skin .skeleton            = skeleton !== undefined ? [skeleton] : this .skeleton (skin .joints);
      skin .inverseBindMatrices = this .inverseBindMatricesAccessors (this .accessors [skin .inverseBindMatrices]);

      if (skeleton !== undefined && !skin .joints .includes (skeleton))
      {
         // Ensure skeleton root node becomes a HAnimJoint node.

         this .joints .add (skeleton);
         skin .joints .push (skeleton);
      }

      // Check if skeleton is cloned.
      const sharedNodes = this .skeletons .getOrInsert (skin .skeleton [0], { });

      sharedNodes .childNode ??= scene .createNode ("Transform") .getValue ();

      skin .sharedNodes  = sharedNodes;
      skin .childNode    = sharedNodes .childNode;
      skin .humanoidNode = scene .createNode ("HAnimHumanoid", false);

      skin .childNode ._children .push (skin .humanoidNode);
   },
   jointsArray (joints, add)
   {
      if (!Array .isArray (joints))
         return [ ];

      // If skin is not references anywhere, don't create HAnimJoint nodes.

      if (add)
         joints .forEach (index => this .joints .add (index));

      return joints;
   },
   skeleton (joints)
   {
      const children = new Set ();

      joints .forEach (index => this .skeletonChildren (index, children));

      return joints .filter (index => !children .has (index));
   },
   skeletonChildren (index, set)
   {
      // Must use nodes from input here.
      const node = this .input .nodes [index];

      if (!(node instanceof Object))
         return;

      const children = node .children;

      if (!Array .isArray (children))
         return;

      for (const child of children)
      {
         set .add (child);
         this .skeletonChildren (child, set);
      }
   },
   inverseBindMatricesAccessors (inverseBindMatrices)
   {
      if (!inverseBindMatrices)
         return [ ];

      const
         array    = inverseBindMatrices .array,
         length   = array .length,
         matrices = [ ];

      for (let i = 0; i < length; i += 16)
         matrices .push (new Matrix4 (... array .subarray (i, i + 16)));

      return matrices;
   },
   skinsHumanoid ()
   {
      this .skins .forEach (skin => this .skinHumanoid (skin));
   },
   skinHumanoid: (() =>
   {
      const
         translation = new Vector3 (),
         rotation    = new Rotation4 (),
         scale       = new Vector3 ();

      return function (skin)
      {
         const
            scene        = this .getScene (),
            humanoidNode = skin .humanoidNode,
            name         = this .sanitizeName (skin .name);

         if (name)
            scene .addNamedNode (scene .getUniqueName (name), humanoidNode);

         humanoidNode ._name = skin .name ?? "";

         if (this .input .extensions ?.VRM)
            humanoidNode ._skeletalConfiguration = "VRM";
         else
            humanoidNode ._skeletalConfiguration = "GLTF";

         humanoidNode ._skeleton .push (... skin .skeleton
            .map (index => this .nodes [index] ?.transformNode) .filter (node => node));

         for (const [i, joint] of skin .joints .entries ())
         {
            const
               jointNode         = this .nodes [joint] ?.transformNode,
               inverseBindMatrix = skin .inverseBindMatrices [i] ?? Matrix4 .IDENTITY;

            if (!jointNode)
               continue;

            inverseBindMatrix .getTransform (translation, rotation, scale);

            humanoidNode ._joints                .push (jointNode);
            humanoidNode ._jointBindingPositions .push (translation);
            humanoidNode ._jointBindingRotations .push (rotation);
            humanoidNode ._jointBindingScales    .push (scale);
         }

         humanoidNode .setup ();
      };
   })(),
   skinsBBox ()
   {
      this .skins .forEach (skin => this .skinBBox (skin .humanoidNode));
   },
   skinBBox (humanoidNode)
   {
      if (!humanoidNode ._skinCoord .getValue ())
         return;

      const
         jointMatrix = new Matrix4 (),
         layerNode   = new Layer (this .getScene ());

      // Generate joint model matrices.

      layerNode .setup ();
      layerNode .getViewport () .push (layerNode);

      humanoidNode .traverse (TraverseType .DISPLAY, layerNode);

      // Determine points at binding position.

      const
         jointBindingPositions = humanoidNode ._jointBindingPositions,
         jointBindingRotations = humanoidNode ._jointBindingRotations,
         jointBindingScales    = humanoidNode ._jointBindingScales,
         skinCoord             = humanoidNode ._skinCoord,
         points                = Array .from (skinCoord .point, p => p .getValue () .copy ()),
         skinPoints            = [ ];

      for (const [j, jointNode] of humanoidNode ._joints .entries ())
      {
         const skinCoordWeight = jointNode .skinCoordWeight;

         jointMatrix .setTransform (jointBindingPositions [j] ?.getValue (),
                                    jointBindingRotations [j] ?.getValue (),
                                    jointBindingScales [j] ?.getValue ())
         .multRight (jointNode .getValue () .getModelViewMatrix ());

         for (const [c, index] of jointNode .skinCoordIndex .entries ())
         {
            const
               point = points [index],
               skin  = skinPoints [index] ??= point ?.copy ();

            skin ?.add (jointMatrix .multVecMatrix (point .copy ()) .subtract (point) .multiply (skinCoordWeight [c]));
         }
      }

      // Set bbox for all Shape nodes.

      const
         bbox       = Box3 .fromPoints (Object .values (skinPoints) .filter (point => point)),
         bboxSize   = bbox .size,
         bboxCenter = bbox .center;

      for (const meshNode of humanoidNode ._skin)
      {
         meshNode .bboxSize   = bboxSize;
         meshNode .bboxCenter = bboxCenter;
      }
   },
   scenesArray (glTF, scenes, sceneNumber = 0)
   {
      if (!Array .isArray (scenes))
         return;

      const
         scene    = this .getScene (),
         children = scenes .map ((scene, index) => this .sceneObject (scene, index)) .filter (node => node);

      switch (children .length)
      {
         case 0:
         {
            return;
         }
         case 1:
         {
            if (glTF .asset .version >= 2.1 || (sceneNumber === 0 && !this .behavior))
            {
               scene .getRootNodes () .push (children [0]);
               return;
            }

            // falls through
         }
         default:
         {
            // Root

            const switchNode = scene .createNode ("Switch", false);

            scene .addNamedNode    (scene .getUniqueName       ("Scenes"), switchNode);
            scene .addExportedNode (scene .getUniqueExportName ("Scenes"), switchNode);

            // Scenes.

            switchNode ._whichChoice = sceneNumber;
            switchNode ._children    = children;

            switchNode .setup ();

            scenes .pointers = [switchNode];

            scene .getRootNodes () .push (switchNode);
            return;
         }
      }
   },
   sceneObject (sceneObject, index)
   {
      if (!(sceneObject instanceof Object))
         return null;

      const
         lightNode = this .envLightObject (sceneObject .extensions ?.EXT_lights_image_based ?.light),
         nodes     = this .sceneNodesArray (sceneObject .nodes);

      if (Array .isArray (sceneObject .nodes))
         sceneObject .nodes = sceneObject .nodes .map (index => this .nodes [index]);

      if (lightNode)
         nodes .unshift (lightNode);

      switch (nodes .length)
      {
         case 0:
         {
            return null;
         }
         case 1:
         {
            const
               scene = this .getScene (),
               node  = nodes [0];

            if (!node .getName ())
               scene .addNamedNode (scene .getUniqueName (`Scene-${index}`), node);

            sceneObject .pointers = [node];

            return node;
         }
         default:
         {
            const
               scene     = this .getScene (),
               groupNode = scene .createNode ("Group", false),
               name      = this .sanitizeName (scene .name) || `Scene-${index}`;

            scene .addNamedNode (scene .getUniqueName (name), groupNode);

            groupNode ._children = nodes;

            groupNode .setup ();

            sceneObject .pointers = [groupNode];

            return groupNode;
         }
      }
   },
   sceneNodesArray (nodes)
   {
      return this .nodeChildrenArray (nodes);
   },
   exportGroup (name, array)
   {
      if (!Array .isArray (array))
         return;

      const nodes = array .map (object => object .node) .filter (node => node);

      if (!nodes .length)
         return;

      const
         scene     = this .getScene (),
         groupNode = scene .createNode ("Group", false);

      scene .addNamedNode    (scene .getUniqueName       (name), groupNode);
      scene .addExportedNode (scene .getUniqueExportName (name), groupNode);

      groupNode ._visible  = false;
      groupNode ._children = nodes;

      groupNode .setup ();

      scene .getRootNodes () .push (groupNode);
   },
   materialVariantsSwitch ()
   {
      if (!this .materialVariantNodes ?.length)
         return;

      const
         scene      = this .getScene (),
         switchNode = scene .createNode ("Switch", false),
         names      = this .materialVariants .map (object => object .name);

      scene .addNamedNode    (scene .getUniqueName       ("MaterialVariants"), switchNode);
      scene .addExportedNode (scene .getUniqueExportName ("MaterialVariants"), switchNode);

      switchNode ._whichChoice = 0;
      switchNode ._visible     = false;

      switchNode .setup ();
      switchNode .setMetaData ("Interactivity/materialVariants", REFERENCE, Fields .MFString .fromArray (names));

      for (const variantNode of this .materialVariantNodes)
         scene .addRoute (switchNode, "whichChoice", variantNode, "whichChoice");

      scene .getRootNodes () .push (switchNode);
   },
   purgePointerProxies ()
   {
      for (const node of this .pointersProxies)
      {
         if (!node .getCloneCount ())
            node .dispose ();
      }
   },
   createShape (primitive, weights, skin, EXT_mesh_gpu_instancing, extras)
   {
      const
         scene     = this .getScene (),
         shapeNode = this .meshInstancing (EXT_mesh_gpu_instancing) ?? scene .createNode ("Shape", false);

      primitive .appearanceNode ??= this .materialObject (primitive);

      let geometryNode;

      if (!primitive .geometryNode || primitive .targets)
      {
         geometryNode = this .createGeometry (primitive);

         this .targetsArray (geometryNode, primitive .targets, weights, extras);
         this .skinGeometry (geometryNode, skin);

         geometryNode .setup ();

         primitive .material ?.pointers .push (geometryNode);

         if (!primitive .targets)
            primitive .geometryNode = geometryNode;
      }
      else
      {
         geometryNode = primitive .geometryNode;
      }

      shapeNode ._appearance = primitive .appearanceNode;
      shapeNode ._geometry   = geometryNode;
      shapeNode .setup ();

      return shapeNode;
   },
   meshInstancing (EXT_mesh_gpu_instancing)
   {
      if (!(EXT_mesh_gpu_instancing instanceof Object))
         return null;

      let
         attributes  = EXT_mesh_gpu_instancing .attributes,
         translation = this .accessors [attributes ?.TRANSLATION],
         rotation    = this .accessors [attributes ?.ROTATION],
         scale       = this .accessors [attributes ?.SCALE],
         count       = Math .max (translation ?.count ?? 0, rotation ?.count ?? 0, scale ?.count ?? 0);

      if (!count)
         return null;

      if (translation ?.type !== "VEC3")
         translation = null;

      if (rotation ?.type !== "VEC4")
         rotation = null;

      if (scale ?.type !== "VEC3")
         scale = null;

      const
         scene              = this .getScene (),
         instancedShapeNode = scene .createNode ("InstancedShape", false),
         translationArray   = translation ?.array,
         rotationArray      = rotation ?.array,
         scaleArray         = scale ?.array;

      if (translationArray)
         instancedShapeNode ._translations = translationArray;

      if (rotationArray)
      {
         const length = rotation .count * 4;

         for (let i = 0; i < length; i += 4)
         {
            instancedShapeNode ._rotations .push (Rotation4 .fromQuaternion (new Quaternion (rotationArray [i + 0],
                                                                                             rotationArray [i + 1],
                                                                                             rotationArray [i + 2],
                                                                                             rotationArray [i + 3])));
         }
      }

      if (scaleArray)
         instancedShapeNode ._scales = scaleArray;

      instancedShapeNode .setup ();

      return instancedShapeNode;
   },
   targetsArray (geometryNode, targets, weights, extras)
   {
      if (!Array .isArray (targets))
         return;

      if (!targets .length)
         return;

      const
         scene       = this .getScene (),
         targetsNode = scene .createNode ("MorphTargets", false);

      if (Array .isArray (weights))
         targetsNode ._weights = weights;
      else
         targetsNode ._weights .length = targets .length;

      if (!targets .nodes)
      {
         targets .nodes = [ ];

         for (const [i, target] of targets .entries ())
         {
            const
               scene             = this .getScene (),
               targetNode        = scene .createNode ("MorphTarget", false),
               name              = this .sanitizeName (extras ?.targetNames ?.[i]),
               texCoords         = [ ],
               displacementNodes = [ ];

            if (name)
               scene .addNamedNode (scene .getUniqueName (name), targetNode);

            targetNode ._description = extras ?.targetNames ?.[i] ?? "";

            for (const [key, accessorIndex] of Object .entries (target))
            {
               const
                  arrayKey = key .match (/^(TEXCOORD)_(\d+)$/),
                  accessor = this .accessors [accessorIndex];

               switch (arrayKey ?.[1] ?? key)
               {
                  case "COLOR_0":
                     displacementNodes .push (this .createColor (accessor));
                     break;
                  case "TEXCOORD":
                     texCoords [arrayKey ?.[2]] = accessor;
                     break;
                  case "TANGENT":
                     displacementNodes .push (this .createTangent (accessor, "VEC3"));
                     break;
                  case "NORMAL":
                     displacementNodes .push (this .createNormal (accessor));
                     break;
                  case "POSITION":
                     displacementNodes .push (this .createCoordinate (accessor));
                     break;
               }
            }

            displacementNodes .push (this .createMultiTextureCoordinate (texCoords));

            targetNode ._displacements = displacementNodes .filter (node => node);
            targetNode .setup ();

            targets .nodes .push (targetNode);
         }
      }

      targetsNode ._targets .push (... targets .nodes);
      targetsNode .setup ();

      geometryNode ._targets = targetsNode;
   },
   getDefaultAppearance ()
   {
      if (this .defaultAppearance)
         return this .defaultAppearance;

      const
         scene          = this .getScene (),
         appearanceNode = scene .createNode ("Appearance", false),
         materialNode   = scene .createNode ("PhysicalMaterial", false);

      appearanceNode ._alphaMode = "OPAQUE";
      appearanceNode ._material  = materialNode;
      materialNode   ._metallic  = 0;

      materialNode   .setup ();
      appearanceNode .setup ();

      return this .defaultAppearance = appearanceNode;
   },
   hasTextures (materialNode)
   {
      // Test PhysicalMaterial, UnlitMaterial ...

      if (+materialNode .getTextureBits ())
         return true;

      if (materialNode ._extensions ?.some (extension => +extension .getValue () .getTextureBits ()))
         return true;

      return false;
   },
   createMultiTextureTransform (materialNode)
   {
      if (!this .hasTextures (materialNode))
         return null;

      const textureTransformNodes = this .textureTransformNodes
         .sort ((a, b) => a ._mapping .getValue () .localeCompare (b ._mapping .getValue (), "en"));

      switch (textureTransformNodes .length)
      {
         case 0:
         {
            return this .textureTransformNode ??= (() =>
            {
               const
                  scene                = this .getScene (),
                  textureTransformNode = scene .createNode ("TextureTransform", false);

               // Flip Y
               textureTransformNode ._translation .y = -1;
               textureTransformNode ._scale .y       = -1;

               textureTransformNode .setup ();

               return textureTransformNode;
            })();
         }
         case 1:
         {
            return textureTransformNodes [0];
         }
         default:
         {
            const
               scene                = this .getScene (),
               textureTransformNode = scene .createNode ("MultiTextureTransform", false);

            textureTransformNode ._textureTransform = textureTransformNodes;

            textureTransformNode .setup ();

            return textureTransformNode;
         }
      }
   },
   createGeometry (primitive)
   {
      switch (primitive .mode)
      {
         case 0: // POINTS
         {
            return this .createPointSet (primitive);
         }
         case 1: // LINES
         {
            if (primitive .indices)
               return this .createIndexedLineSet (primitive, 1);

            return this .createLineSet (primitive);
         }
         case 2: // LINE_LOOP
         {
            return this .createIndexedLineSet (primitive, 2);
         }
         case 3: // LINE_STRIP
         {
            return this .createIndexedLineSet (primitive, 3);
         }
         default:
         case 4: // TRIANGLES
         {
            if (primitive .indices)
               return this .createIndexedTriangleSet (primitive);

            return this .createTriangleSet (primitive);
         }
         case 5: // TRIANGLE_STRIP
         {
            if (primitive .indices)
               return this .createIndexedTriangleStripSet (primitive);

            return this .createTriangleStripSet (primitive);
         }
         case 6: // TRIANGLE_FAN
         {
            if (primitive .indices)
               return this .createIndexedTriangleFanSet (primitive);

            return this .createTriangleFanSet (primitive);
         }
      }
   },
   createPointSet ({ attributes })
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("PointSet", false);

      geometryNode ._color   = this .createColor (attributes .COLOR [0]);
      geometryNode ._normal  = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent = this .createTangent (attributes .TANGENT);
      geometryNode ._coord   = this .createCoordinate (attributes .POSITION);

      return geometryNode;
   },
   createIndexedLineSet ({ attributes, indices }, mode)
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("IndexedLineSet", false);

      geometryNode ._color   = this .createColor (attributes .COLOR [0]);
      geometryNode ._normal  = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent = this .createTangent (attributes .TANGENT);
      geometryNode ._coord   = this .createCoordinate (attributes .POSITION);

      switch (mode)
      {
         case 1: // LINES
         {
            const
               coordIndex = geometryNode ._coordIndex,
               array      = indices .array,
               numIndices = array .length;

            for (let i = 0; i < numIndices; i += 2)
               coordIndex .push (array [i], array [i + 1], -1);

            break;
         }
         case 2: // LINE_LOOP
         {
            const coordIndex = geometryNode ._coordIndex;

            if (indices)
            {
               coordIndex .setValue (indices .array);

               if (coordIndex .length)
                  coordIndex .push (coordIndex [0], -1);
            }
            else
            {
               const coord = geometryNode ._coord;

               if (coord ?.point .length)
               {
                  for (const i of coord .point .keys ())
                     coordIndex .push (i);

                  coordIndex .push (0, -1);
               }
            }

            break;
         }
         case 3: // LINE_STRIP
         {
            const coordIndex = geometryNode ._coordIndex;

            if (indices)
            {
               coordIndex .setValue (indices .array);

               if (coordIndex .length)
                  coordIndex .push (-1);
            }
            else
            {
               const coord = geometryNode ._coord;

               if (coord ?.point .length)
               {
                  for (const i of coord .point .keys ())
                     coordIndex .push (i);

                  coordIndex .push (-1);
               }
            }

            break;
         }
      }

      return geometryNode;
   },
   createLineSet ({ attributes })
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("LineSet", false);

      geometryNode ._color   = this .createColor (attributes .COLOR [0]);
      geometryNode ._normal  = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent = this .createTangent (attributes .TANGENT);
      geometryNode ._coord   = this .createCoordinate (attributes .POSITION);

      return geometryNode;
   },
   createIndexedTriangleSet ({ attributes, indices, material })
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("IndexedTriangleSet", false);

      geometryNode ._solid           = !material ?.doubleSided;
      geometryNode ._index           = indices .array;
      geometryNode ._color           = this .createColor (attributes .COLOR [0]);
      geometryNode ._texCoord        = this .createMultiTextureCoordinate (attributes .TEXCOORD, material);
      geometryNode ._normal          = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent         = this .createTangent (attributes .TANGENT);
      geometryNode ._coord           = this .createCoordinate (attributes .POSITION);
      geometryNode ._normalPerVertex = !! geometryNode ._normal .getValue ();

      return geometryNode;
   },
   createTriangleSet ({ attributes, material })
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("TriangleSet", false);

      geometryNode ._solid           = !material ?.doubleSided;
      geometryNode ._color           = this .createColor (attributes .COLOR [0]);
      geometryNode ._texCoord        = this .createMultiTextureCoordinate (attributes .TEXCOORD, material);
      geometryNode ._normal          = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent         = this .createTangent (attributes .TANGENT);
      geometryNode ._coord           = this .createCoordinate (attributes .POSITION);
      geometryNode ._normalPerVertex = !! geometryNode ._normal .getValue ();

      return geometryNode;
   },
   createIndexedTriangleStripSet ({ attributes, indices, material })
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("IndexedTriangleStripSet", false);

      geometryNode ._solid           = !material ?.doubleSided;
      geometryNode ._index           = indices .array;
      geometryNode ._color           = this .createColor (attributes .COLOR [0]);
      geometryNode ._texCoord        = this .createMultiTextureCoordinate (attributes .TEXCOORD, material);
      geometryNode ._normal          = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent         = this .createTangent (attributes .TANGENT);
      geometryNode ._coord           = this .createCoordinate (attributes .POSITION);
      geometryNode ._normalPerVertex = !! geometryNode ._normal .getValue ();

      return geometryNode;
   },
   createTriangleStripSet ({ attributes, material })
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("TriangleStripSet", false);

      geometryNode ._solid           = !material ?.doubleSided;
      geometryNode ._color           = this .createColor (attributes .COLOR [0]);
      geometryNode ._texCoord        = this .createMultiTextureCoordinate (attributes .TEXCOORD, material);
      geometryNode ._normal          = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent         = this .createTangent (attributes .TANGENT);
      geometryNode ._coord           = this .createCoordinate (attributes .POSITION);
      geometryNode ._normalPerVertex = !! geometryNode ._normal .getValue ();

      const coord = geometryNode ._coord;

      if (coord)
      {
         if (coord .point .length)
            geometryNode ._stripCount = [coord .point .length];
      }

      return geometryNode;
   },
   createIndexedTriangleFanSet ({ attributes, indices, material })
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("IndexedTriangleFanSet", false);

      geometryNode ._solid           = !material ?.doubleSided;
      geometryNode ._index           = indices .array;
      geometryNode ._color           = this .createColor (attributes .COLOR [0]);
      geometryNode ._texCoord        = this .createMultiTextureCoordinate (attributes .TEXCOORD, material);
      geometryNode ._normal          = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent         = this .createTangent (attributes .TANGENT);
      geometryNode ._coord           = this .createCoordinate (attributes .POSITION);
      geometryNode ._normalPerVertex = !! geometryNode ._normal .getValue ();

      return geometryNode;
   },
   createTriangleFanSet ({ attributes, material })
   {
      const
         scene        = this .getScene (),
         geometryNode = scene .createNode ("TriangleFanSet", false);

      geometryNode ._solid           = !material ?.doubleSided;
      geometryNode ._color           = this .createColor (attributes .COLOR [0]);
      geometryNode ._texCoord        = this .createMultiTextureCoordinate (attributes .TEXCOORD, material);
      geometryNode ._normal          = this .createNormal (attributes .NORMAL);
      geometryNode ._tangent         = this .createTangent (attributes .TANGENT);
      geometryNode ._coord           = this .createCoordinate (attributes .POSITION);
      geometryNode ._normalPerVertex = !! geometryNode ._normal .getValue ();

      const coord = geometryNode ._coord;

      if (coord)
      {
         if (coord .point .length)
            geometryNode ._fanCount = [coord .point .length];
      }

      return geometryNode;
   },
   createColor: (() =>
   {
      const TypeNames = new Map ([
         ["VEC3", "Color"],
         ["VEC4", "ColorRGBA"],
      ]);

      return function (color)
      {
         if (!(color instanceof Object))
            return null;

         const typeName = TypeNames .get (color .type);

         if (!typeName)
            return null;

         if (color .colorNode)
            return color .colorNode;

         const
            scene     = this .getScene (),
            colorNode = scene .createNode (typeName, false);

         colorNode ._color = color .array;

         colorNode .setup ();

         return color .colorNode = colorNode;
      };
   })(),
   createMultiTextureCoordinate (texCoords, material)
   {
      if (material)
      {
         const
            appearanceNode = this .materialObject ({ material }),
            materialNode   = appearanceNode ._material .getValue ();

         if (!this .hasTextures (materialNode))
            return null;
      }

      if (texCoords .textureCoordinateNode)
         return texCoords .textureCoordinateNode;

      const textureCoordinateNodes = material
         ? Array .from (material .texCoordMappings .entries ())
            .sort ((a, b) => a [0] .localeCompare (b [0], "en"))
            .sort ((a, b) => a [1] - b [1])
            .map (([mapping, i]) => this .createTextureCoordinate (texCoords [i], mapping))
            .filter (node => node)
         : texCoords .map (texCoord => this .createTextureCoordinate (texCoord, ""))
            .filter (node => node);

      switch (textureCoordinateNodes .length)
      {
         case 0:
         {
            return null;
         }
         case 1:
         {
            return texCoords .textureCoordinateNode = textureCoordinateNodes [0];
         }
         default:
         {
            const
               scene                 = this .getScene (),
               textureCoordinateNode = scene .createNode ("MultiTextureCoordinate", false);

            textureCoordinateNode ._texCoord = textureCoordinateNodes;
            textureCoordinateNode .setup ();

            return texCoords .textureCoordinateNode = textureCoordinateNode;
         }
      }
   },
   createTextureCoordinate (texCoord, mapping)
   {
      if (texCoord ?.type !== "VEC2")
         return null;

      if (texCoord [mapping])
         return texCoord [mapping];

      const
         scene                 = this .getScene (),
         textureCoordinateNode = scene .createNode ("TextureCoordinate", false);

      textureCoordinateNode ._mapping = mapping;
      textureCoordinateNode ._point   = texCoord .array;

      textureCoordinateNode .setup ();

      return texCoord [mapping] = textureCoordinateNode;
   },
   createNormal (normal)
   {
      if (normal ?.type !== "VEC3")
         return null;

      if (normal .normalNode)
         return normal .normalNode;

      const
         scene      = this .getScene (),
         normalNode = scene .createNode ("Normal", false);

      normalNode ._vector = normal .array;

      normalNode .setup ();

      return normal .normalNode = normalNode;
   },
   createTangent (tangent, type = "VEC4")
   {
      // Morph tangents are VEC3.

      if (tangent ?.type !== type)
         return null;

      if (tangent .tangentNode)
         return tangent .tangentNode;

      const
         scene       = this .getScene (),
         tangentNode = scene .createNode ("Tangent", false);

      const e = [ ];

      tangentNode ._vector = tangent .type === "VEC3"
         ? Array .from (tangent .array) .flatMap ((v, i, a) => i % 3 ? e : [v, a [i + 1], a [i + 2], 0])
         : tangent .array;

      tangentNode .setup ();

      return tangent .tangentNode = tangentNode;
   },
   createCoordinate (position)
   {
      if (position ?.type !== "VEC3")
         return null;

      if (position .coordinateNode)
         return position .coordinateNode;

      const
         scene          = this .getScene (),
         coordinateNode = scene .createNode ("Coordinate", false);

      coordinateNode ._point = position .array;

      coordinateNode .setup ();

      return position .coordinateNode = coordinateNode;
   },
   animationsArray (animations)
   {
      if (!Array .isArray (animations))
         return;

      for (const [i, animation] of animations .entries ())
         this .animationObject (i, animation);
   },
   animationObject (index, animation)
   {
      if (!(animation instanceof Object))
         return null;

      const
         scene          = this .getScene (),
         timeSensorNode = scene .createNode ("TimeSensor", false),
         channelNodes   = this .animationChannelsArray (animation .channels, animation .samplers, timeSensorNode);

      if (!channelNodes .length)
         return;

      const
         groupNode = scene .createNode ("Group", false),
         name      = this .sanitizeName (animation .name);

      scene .addNamedNode (scene .getUniqueName (name || `Animation${index + 1}`), groupNode);
      scene .addNamedNode (scene .getUniqueName (`Timer${index + 1}`), timeSensorNode);
      scene .addExportedNode (scene .getUniqueExportName (name || `Animation${index + 1}`), groupNode);
      scene .addExportedNode (scene .getUniqueExportName (`Timer${index + 1}`), timeSensorNode);

      timeSensorNode ._description = this .description (animation .name) || `Animation ${index + 1}`;

      groupNode ._children .push (timeSensorNode, ... channelNodes);

      timeSensorNode .setup ();
      groupNode .setup ();

      animation .node = groupNode;

      if (this .behavior)
      {
         timeSensorNode .setMetaData ("Interactivity/animation", REFERENCE, index);
         this .behaviorNodes .add (timeSensorNode);
      }
   },
   animationChannelsArray (channels, samplers, timeSensorNode)
   {
      if (!Array .isArray (channels))
         return [ ];

      if (!Array .isArray (samplers))
         return [ ];

      // Determine cycleInterval.

      const cycleInterval = channels .map (channel => samplers [channel .sampler])
         .map (sampler => this .accessors [sampler ?.input])
         .filter (input => input ?.max .length)
         .reduce ((value, input) => Math .max (value, input .max [0]), 0);

      timeSensorNode ._cycleInterval = cycleInterval;

      // Get interpolators.

      channels = channels
         .flatMap (channel => this .animationChannelObject (channel, samplers, timeSensorNode));

      // Insert Script nodes after last interpolator.

      for (const scriptNode of this .animationScripts)
      {
         const index = channels .findLastIndex (node => node .getFields ()
            .some (field => Array .from (field .getOutputRoutes ())
               .some (route => route .getDestinationNode () === scriptNode)));

         channels .splice (index + 1, 0, scriptNode);
      }

      this .animationScripts .length = 0;

      return channels;
   },
   animationChannelObject (channel, samplers, timeSensorNode)
   {
      if (!(channel instanceof Object))
         return [ ];

      const target = channel .target;

      if (!(target instanceof Object))
         return [ ];

      const node = this .nodes [target .node] ?.transformNode;

      if (!node && target .path !== "pointer")
         return [ ];

      const sampler = samplers [channel .sampler];

      if (!sampler)
         return [ ];

      const input = this .accessors [sampler .input];

      if (!input)
         return [ ];

      if (!input .array .length)
         return [ ];

      const output = this .accessors [sampler .output];

      if (!output)
         return [ ];

      if (!output .array .length)
         return [ ];

      return this .createInterpolator (timeSensorNode, node, target, sampler .interpolation, input .array, output, timeSensorNode ._cycleInterval .getValue ());
   },
   createInterpolator (timeSensorNode, node, target, interpolation, times, keyValues, cycleInterval)
   {
      switch (target .path)
      {
         case "pointer":
         {
            const [node, field] = this .getPointer (target .extensions ?.KHR_animation_pointer ?.pointer);

            return this .createAnimationPointerInterpolator (timeSensorNode, node, field, interpolation, times, keyValues, cycleInterval);
         }
         case "translation":
         case "rotation":
         case "scale":
         case "visible":
         {
            const field = node .getField (target .path);

            return this .createAnimationPointerInterpolator (timeSensorNode, node, field, interpolation, times, keyValues, cycleInterval);
         }
         case "weights":
         {
            const
               [node, field]    = this .getPointer (`/nodes/${target .node}/weights`),
               interpolatorNode = this .createAnimationPointerInterpolator (timeSensorNode, node, field, interpolation, times, keyValues, cycleInterval);

            return [interpolatorNode, node];
         }
         default:
         {
            return [ ];
         }
      }
   },
   createAnimationPointerInterpolator: (() =>
   {
      const interpolators = new Map ([
         [X3DConstants .SFBool,  { typeName: "BooleanSequencer",         linear: true }],
         [X3DConstants .SFInt32, { typeName: "IntegerSequencer",         linear: true }],
         [X3DConstants .SFFloat, { typeName: "ScalarInterpolator",       linear: false }],
         [X3DConstants .SFVec2f, { typeName: "PositionInterpolator2D",   linear: false }],
         [X3DConstants .SFVec3f, { typeName: "PositionInterpolator",     linear: false }],
         [X3DConstants .MFFloat, { typeName: "CoordinateInterpolator1D", linear: false }],
      ]);

      return function (timeSensorNode, node, field, interpolation, times, keyValues, cycleInterval)
      {
         if (!(node && field))
            return [ ];

         const scene = this .getScene ();

         switch (field .getType ())
         {
            case X3DConstants .SFColor:
            {
               const interpolatorNodes = [ ];

               let colors, transparencies;

               switch ((keyValues .array .length / times .length) % 3)
               {
                  case 0: // Color3 pointer
                  {
                     colors = keyValues .array;
                     break;
                  }
                  default: // Color4 pointer
                  {
                     colors         = keyValues .array .filter ((_, i) => i % 4 < 3),
                     transparencies = keyValues .array .filter ((_, i) => i % 4 === 3);

                     transparencies = transparencies .every (value => value >= 1)
                        ? undefined
                        : transparencies .map (value => 1 - value);

                     break;
                  }
               }

               const interpolatorNode = this .createNamedInterpolator ("ColorInterpolator", interpolation, times, colors, cycleInterval);

               scene .addNamedNode (scene .getUniqueName (`${$.toUpperCaseFirst (field .getName ())}Interpolator`), interpolatorNode);

               scene .addRoute (timeSensorNode, "fraction_changed", interpolatorNode, "set_fraction");
               scene .addRoute (interpolatorNode, "value_changed", node, field .getName ());

               interpolatorNodes .push (interpolatorNode);

               // These are currently the only two affected fields, which are SFColor but pointer is Color4.
               if (/^(?:baseColor|emissiveColor)$/ .test (field .getName ()) && transparencies)
               {
                  const interpolatorNode = this .createNamedInterpolator ("ScalarInterpolator", interpolation, times, transparencies, cycleInterval);

                  scene .addNamedNode (scene .getUniqueName ("TransparencyInterpolator"), interpolatorNode);

                  scene .addRoute (timeSensorNode, "fraction_changed", interpolatorNode, "set_fraction");
                  scene .addRoute (interpolatorNode, "value_changed", node, "transparency");

                  interpolatorNodes .push (interpolatorNode);
               }

               return interpolatorNodes;
            }
            case X3DConstants .SFColorRGBA:
            {
               const interpolatorNodes = [ ];

               let
                  colors         = keyValues .array .filter ((_, i) => i % 4 < 3),
                  transparencies = keyValues .array .filter ((_, i) => i % 4 === 3);

               transparencies = transparencies .every (value => value >= 1)
                  ? undefined
                  : transparencies .map (value => 1 - value);

               // Script

               const scriptNode = scene .createNode ("Script", false);

               scriptNode .addUserDefinedField (X3DConstants .inputOutput, "color",         new Fields .SFColor (1, 1, 1));
               scriptNode .addUserDefinedField (X3DConstants .inputOutput, "alpha" ,        new Fields .SFFloat (1));
               scriptNode .addUserDefinedField (X3DConstants .outputOnly,  "value_changed", new Fields .SFColorRGBA ());

               scriptNode ._url = [/* js */ `ecmascript:

function eventsProcessed ()
{
   value_changed [0] = color [0];
   value_changed [1] = color [1];
   value_changed [2] = color [2];
   value_changed [3] = alpha;
}
   `];

               scriptNode .setup ();

               scene .addNamedNode (scene .getUniqueName ("CombineColorRGBAScript"), scriptNode);
               scene .addRoute (scriptNode, "value_changed", node, field .getName ());

               // ColorInterpolator

               const interpolatorNode = this .createNamedInterpolator ("ColorInterpolator", interpolation, times, colors, cycleInterval);

               scene .addNamedNode (scene .getUniqueName (`${$.toUpperCaseFirst (field .getName ())}Interpolator`), interpolatorNode);

               scene .addRoute (timeSensorNode, "fraction_changed", interpolatorNode, "set_fraction");
               scene .addRoute (interpolatorNode, "value_changed", scriptNode, "color");

               interpolatorNodes .push (interpolatorNode);

               // AlphaInterpolator

               if (transparencies)
               {
                  const interpolatorNode = this .createNamedInterpolator ("ScalarInterpolator", interpolation, times, transparencies, cycleInterval);

                  scene .addNamedNode (scene .getUniqueName ("AlphaInterpolator"), interpolatorNode);

                  scene .addRoute (timeSensorNode, "fraction_changed", interpolatorNode, "set_fraction");
                  scene .addRoute (interpolatorNode, "value_changed", scriptNode, "alpha");

                  interpolatorNodes .push (interpolatorNode);
               }

               interpolatorNodes .push (scriptNode);

               return interpolatorNodes;
            }
            case X3DConstants .SFRotation:
            {
               const interpolatorNode = this .createOrientationInterpolator (interpolation, times, keyValues .array, cycleInterval);

               scene .addNamedNode (scene .getUniqueName (`${$.toUpperCaseFirst (field .getName ())}Interpolator`), interpolatorNode);

               scene .addRoute (timeSensorNode, "fraction_changed", interpolatorNode, "set_fraction");
               scene .addRoute (interpolatorNode, "value_changed", node, field .getName ());

               return interpolatorNode;
            }
            case X3DConstants .SFBool:
            case X3DConstants .SFInt32:
            case X3DConstants .SFFloat:
            case X3DConstants .SFVec2f:
            case X3DConstants .SFVec3f:
            case X3DConstants .MFFloat:
            {
               const
                  { typeName, linear } = interpolators .get (field .getType ()),
                  metadata             = node .getType () .includes (X3DConstants .X3DMetadataObject),
                  firstName            = $.toUpperCaseFirst (metadata ? node ._name .getValue () : field .getName ()),
                  secondName           = typeName .replace (/^.*?(Sequencer|Interpolator).*$/, "$1");

               const interpolatorNode = this .createNamedInterpolator (typeName, linear ? "LINEAR" : interpolation, times, keyValues .array, cycleInterval);

               scene .addNamedNode (scene .getUniqueName (firstName + secondName), interpolatorNode);

               scene .addRoute (timeSensorNode, "fraction_changed", interpolatorNode, "set_fraction");
               scene .addRoute (interpolatorNode, "value_changed", node, field .getName ());

               return interpolatorNode;
            }
            default:
            {
               return [ ];
            }
         }
      };
   })(),
   getPointer (pointer = "")
   {
      const
         path = pointer .split ("/") .filter (p => p),
         name = path .pop ();

      let glTF = this .input;

      for (const property of path)
         glTF = glTF ?.[property];

      return glTF ?.pointers
         ?.filter (node => node .getType () .includes (X3DConstants .X3DMetadataObject) ? node ._name .equals (name) : true)
         ?.map (node => [node, $.try (() => node ?.getField (GLTFPointerAliases .getAlias (pointer, node)))])
         ?.find (([, field]) => field)
         ?? [ ];
   },
   createNamedInterpolator (typeName, interpolation, times, keyValues, cycleInterval)
   {
      const
         scene            = this .getScene (),
         interpolatorNode = scene .createNode (typeName, false);

      switch (times .length > 1 ? interpolation : "LINEAR")
      {
         case "STEP":
         {
            const
               components = keyValues .length / times .length,
               key        = [ ],
               keyValue   = [ ];

            // Key

            key .push (times [0] / cycleInterval);

            const numKeys = times .length;

            for (let i = 1; i < numKeys; ++ i)
               key .push (times [i] / cycleInterval, times [i] / cycleInterval);

            // KeyValue

            for (let c = 0; c < components; ++ c)
               keyValue .push (keyValues [c]);

            const
               numKeyValues = keyValues .length - components,
               components2  = components * 2;

            for (let i = 0; i < numKeyValues; i += components)
            {
               for (let c = 0; c < components2; ++ c)
                  keyValue .push (keyValues [i + c]);
            }

            // Finish

            interpolatorNode ._key      = key;
            interpolatorNode ._keyValue = keyValue;

            interpolatorNode .setup ();

            return interpolatorNode;
         }
         default:
         case "LINEAR":
         {
            interpolatorNode ._key      = times .map (t => t / cycleInterval);
            interpolatorNode ._keyValue = keyValues;

            interpolatorNode .setup ();

            return interpolatorNode;
         }
         case "CUBICSPLINE":
         {
            const
               components = keyValues .length / (times .length * 3),
               key        = [ ],
               keyValue   = [ ];

            const
               length  = Math .floor (times .at (-1) * SAMPLES_PER_SECOND),
               samples = Array .from ({ length }, (_, i) => i / (length - 1) * times .at (-1));

            for (const t of samples)
            {
               key .push (t / cycleInterval);
               this .cubicSplineInterpolation (t, times, keyValues, components, keyValue);
            }

            // Finish

            interpolatorNode ._key      = key;
            interpolatorNode ._keyValue = keyValue;

            interpolatorNode .setup ();

            return interpolatorNode;
         }
      }
   },
   createOrientationInterpolator (interpolation, times, keyValues, cycleInterval)
   {
      const
         scene            = this .getScene (),
         interpolatorNode = scene .createNode ("OrientationInterpolator", false);

      switch (interpolation)
      {
         case "STEP":
         {
            // Key

            interpolatorNode ._key .push (times [0] / cycleInterval);

            const numKeys = times .length;

            for (let i = 1; i < numKeys; ++ i)
               interpolatorNode ._key .push (times [i] / cycleInterval, times [i] / cycleInterval);

            // KeyValue

            const quaternion0 = new Quaternion (
               keyValues [0],
               keyValues [1],
               keyValues [2],
               keyValues [3],
            )
            .normalize ();

            interpolatorNode ._keyValue .push (Rotation4 .fromQuaternion (quaternion0));

            const numKeyValues = keyValues .length - 4;

            for (let i = 0; i < numKeyValues; i += 4)
            {
               const quaternion1 = new Quaternion (
                  keyValues [i],
                  keyValues [i + 1],
                  keyValues [i + 2],
                  keyValues [i + 3],
               )
               .normalize ();

               const quaternion2 = new Quaternion (
                  keyValues [i + 4],
                  keyValues [i + 5],
                  keyValues [i + 6],
                  keyValues [i + 7],
               )
               .normalize ();

               interpolatorNode ._keyValue .push (
                  Rotation4 .fromQuaternion (quaternion1),
                  Rotation4 .fromQuaternion (quaternion2),
               );
            }

            // Finish

            interpolatorNode .setup ();

            return interpolatorNode;
         }
         default:
         case "LINEAR":
         {
            interpolatorNode ._key = times .map (t => t / cycleInterval);

            const numKeyValues = keyValues .length;

            for (let i = 0; i < numKeyValues; i += 4)
            {
               const quaternion = new Quaternion (
                  keyValues [i],
                  keyValues [i + 1],
                  keyValues [i + 2],
                  keyValues [i + 3],
               )
               .normalize ();

               interpolatorNode ._keyValue .push (Rotation4 .fromQuaternion (quaternion));
            }

            interpolatorNode .setup ();

            return interpolatorNode;
         }
         case "CUBICSPLINE":
         {
            const
               length      = Math .floor (times .at (-1) * SAMPLES_PER_SECOND),
               samples     = Array .from ({ length }, (_, i) => i / (length - 1) * times .at (-1)),
               quaternions = [ ];

            for (const t of samples)
            {
               interpolatorNode ._key .push (t / cycleInterval);
               this .cubicSplineInterpolation (t, times, keyValues, 4, quaternions);
            }

            const numQuaternions = quaternions .length;

            for (let q = 0; q < numQuaternions; q += 4)
            {
               const quaternion = new Quaternion (
                  quaternions [q],
                  quaternions [q + 1],
                  quaternions [q + 2],
                  quaternions [q + 3],
               )
               .normalize ();

               interpolatorNode ._keyValue .push (Rotation4 .fromQuaternion (quaternion));
            }

            interpolatorNode .setup ();

            return interpolatorNode;
         }
      }
   },
   cubicSplineInterpolation (time, times, values, components, result)
   {
      const
         index1     = Algorithm .clamp (Algorithm .upperBound (times, 0, times .length, time), 1, times .length - 1),
         index0     = index1 - 1,
         index1_3_1 = (index1 * 3 + 1) * components,
         index1_3_0 = (index1 * 3 + 0) * components,
         index0_3_1 = (index0 * 3 + 1) * components,
         index0_3_2 = (index0 * 3 + 2) * components,
         td         = times [index1] - times [index0],
         t1         = (time - times [index0]) / td,
         t2         = t1 * t1,
         t3         = t2 * t1;

      for (let c = 0; c < components; ++ c)
      {
         let
            v0 = values [index0_3_1 + c],
            b0 = values [index0_3_2 + c],
            v1 = values [index1_3_1 + c],
            a1 = values [index1_3_0 + c];

         v0 *= 2 * t3 - 3 * t2 + 1;
         b0 *= td * (t3 - 2 * t2 + t1);
         v1 *= -2 * t3 + 3 * t2;
         a1 *= td * (t3 - t2);

         result .push (v0 + b0 + v1 + a1);
      }
   },
   vectorValue (array, vector)
   {
      if (!Array .isArray (array))
         return false;

      if (array .length !== vector .length)
         return false;

      vector .set (... array);

      return true;
   },
   numberValue (value, defaultValue)
   {
      if (typeof value !== "number")
         return defaultValue;

      return value;
   },
   stringValue (value, defaultValue)
   {
      if (typeof value !== "string")
         return defaultValue;

      return value;
   },
   description (string)
   {
      return string ?.replace (/_+/g, " ") .trim () ?? "";
   },
});

export default GLTF2Parser;
