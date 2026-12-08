import Fields               from "../../Fields.js";
import X3DFieldDefinition   from "../../Base/X3DFieldDefinition.js";
import FieldDefinitionArray from "../../Base/FieldDefinitionArray.js";
import X3DNode              from "../Core/X3DNode.js";
import X3DChildNode         from "../Core/X3DChildNode.js";
import X3DConstants         from "../../Base/X3DConstants.js";
import X3DCast              from "../../Base/X3DCast.js";
import URLs                 from "../../Browser/Networking/URLs.js";
import PointingType         from "../../Browser/PointingDeviceSensor/PointingType.js";
import GLTFExtensions       from "../../Parser/GLTFExtensions.js";
import GLTFPointerAliases   from "../../Parser/GLTFPointerAliases.js";
import * as Interactivity   from "../../../../node_modules/@khronosgroup/gltf-interactivity-engine/build/index.js";
import Algorithm            from "../../../standard/Math/Algorithm.js";
import Color3               from "../../../standard/Math/Numbers/Color3.js";
import Color4               from "../../../standard/Math/Numbers/Color4.js";
import Matrix3              from "../../../standard/Math/Numbers/Matrix3.js";
import Matrix4              from "../../../standard/Math/Numbers/Matrix4.js";
import Quaternion           from "../../../standard/Math/Numbers/Quaternion.js";
import Rotation4            from "../../../standard/Math/Numbers/Rotation4.js";
import Vector2              from "../../../standard/Math/Numbers/Vector2.js";
import Vector3              from "../../../standard/Math/Numbers/Vector3.js";
import Vector4              from "../../../standard/Math/Numbers/Vector4.js";
//import DEVELOPMENT          from "../../DEVELOPMENT.js";

const
   _active       = Symbol (),
   _doneCallback = Symbol (),
   _animation    = Symbol ();

const Types = new Map ([
   [X3DConstants .SFBool,       "bool"],
   [X3DConstants .SFColor,      "float3"],
   [X3DConstants .SFColorRGBA,  "float4"],
   [X3DConstants .SFDouble,     "float"],
   [X3DConstants .SFFloat,      "float"],
   [X3DConstants .SFInt32,      "int"],
   [X3DConstants .SFMatrix3d,   "float3x3"],
   [X3DConstants .SFMatrix3f,   "float3x3"],
   [X3DConstants .SFMatrix4d,   "float4x4"],
   [X3DConstants .SFMatrix4f,   "float4x4"],
   [X3DConstants .SFQuaternion, "float4"],
   [X3DConstants .SFRotation,   "float4"],
   [X3DConstants .SFTime,       "float"],
   [X3DConstants .SFVec2d,      "float2"],
   [X3DConstants .SFVec2f,      "float2"],
   [X3DConstants .SFVec3d,      "float3"],
   [X3DConstants .SFVec3f,      "float3"],
   [X3DConstants .SFVec4d,      "float4"],
   [X3DConstants .SFVec4f,      "float4"],
]);

const
   BASE_COLOR_FLAG     = 0,
   SPECULAR_COLOR_FLAG = 1,
   SOLID_FLAG          = 2;

/**
 * THIS NODE IS STILL EXPERIMENTAL.
 */

function BehaviorEngine (executionContext)
{
   X3DChildNode .call (this, executionContext);

   this .addType (X3DConstants .BehaviorEngine);

   // Private properties

   this .animations     = [ ];
   this .transformNodes = new Map ();
   this .parents        = new Map ();
   this .pointers       = new Map ();
   this .cache          = new Map ();
}

Object .assign (Object .setPrototypeOf (BehaviorEngine .prototype, X3DChildNode .prototype),
{
   Color3: new Color3 (),
   Color4: new Color4 (),
   Matrix3: new Matrix3 (),
   Matrix4: new Matrix4 (),
   Quaternion: new Quaternion (),
   Rotation4: new Rotation4 (),
   Vector2: new Vector2 (),
   Vector3: new Vector3 (),
   Vector4: new Vector4 (),
   initialize ()
   {
      X3DChildNode .prototype .initialize .call (this);

      // Engine

      this .fps      = 60;
      this .eventBus = new Interactivity .DOMEventBus ();
      this .engine   = new Interactivity .BasicBehaveEngine (this .fps, this .eventBus);

      this .engine .pauseEventQueue ();

      this .engine .getWorld           = () => this .getWorld ();
      this .engine .startAnimation     = (... args) => this .startAnimation (... args);
      this .engine .stopAnimation      = (... args) => this .stopAnimation (... args);
      this .engine .stopAnimationAt    = (... args) => this .stopAnimationAt (... args);
      this .engine .getParentNodeIndex = (... args) => this .getParentNodeIndex (... args);

      // Events

      this .getLive () .addInterest ("set_enabled__", this);

      this ._enabled .addInterest ("set_enabled__", this);
      this ._graph   .addInterest ("set_graph__",   this);
      this ._graphs  .addInterest ("set_graph__",   this);
      this ._nodes   .addInterest ("set_nodes__",   this);

      this .set_nodes__ ();
      this .set_graph__ ();
      this .set_enabled__ ();
   },
   set_enabled__ ()
   {
      const browser = this .getBrowser ();

      if (this .getLive () .getValue () && this ._enabled .getValue ())
      {
         browser .pointingEvents () .addInterest ("set_pointing__", this);
         browser .addPointingDeviceSensor (this);
         this .engine .playEventQueue ();
      }
      else
      {
         browser .pointingEvents () .removeInterest ("set_pointing__", this);
         browser .removePointingDeviceSensor (this);
         this .engine .pauseEventQueue ();
      }
   },
   set_graph__ ()
   {
      try
      {
         const
            graph = this ._graphs [this ._graph .getValue ()],
            run   = this .getLive () .getValue () && this ._enabled .getValue ();

         this .engine .clearEventList ();
         this .engine .clearPointerInterpolation ();
         this .engine .clearVariableInterpolation ();
         this .engine .clearScheduledDelays ();
         this .engine .clearValueEvaluationCache ();

         this .engine .loadBehaveGraph (JSON .parse (graph), run);

         for (const [i, versionPart] of ["majorVersion", "minorVersion"] .entries ())
         {
            this .engine .registerJsonPointer (
               `/extensions/KHR_interactivity/asset/${versionPart}`,
               () => [+this ._version .getValue () .split (".") [i]],
               Function .prototype,
               "int",
               true
            );
         }

         for (const extension of GLTFExtensions)
         {
            this .engine .registerJsonPointer (
               `/extensions/KHR_interactivity/asset/extensions/${extension}/enabled`,
               () => [true],
               Function .prototype,
               "bool",
               true
            );
         }

         const limits = [
            "maxActiveAnimations",
            "maxActiveDelays",
            "maxActivePropertyInterpolations",
            "maxActiveVariableInterpolations",
         ];

         for (const name of limits)
         {
            this .engine .registerJsonPointer (
               `/extensions/KHR_interactivity/limits/${name}`,
               () => [2 ** 16],
               Function .prototype,
               "int",
               true
            );
         }
      }
      catch (error)
      {
         console .error (new Error (`${this .getTypeName ()}: Couldn't parse graph ${this ._graph}.`, { cause: error }));

         this .engine .loadBehaveGraph ({ }, false);
      }
   },
   set_animations__ ()
   {
      for (const timeSensor of this .animations)
         timeSensor .setMetaData ("Interactivity/cycleInterval", URLs .getProviderURL (), timeSensor ._cycleInterval);

      // Register JSON Pointers

      const numAnimations = this .animations .length;

      this .engine .registerJsonPointer (
         `/animations.length`,
         () => [numAnimations],
         Function .prototype,
         "int",
         true
      );

      this .engine .registerJsonPointer (
         `/animations/${numAnimations}`,
         (pointer) => [pointer],
         Function .prototype,
         "ref",
         true
      );

      this .engine .registerJsonPointer (
         `/animations/${numAnimations}/extensions/KHR_interactivity/isPlaying`,
         (pointer) =>
         {
            const
               animationIndex = +pointer .match (/^\/animations\/(\d+)\//) [1],
               timeSensor     = this .animations [animationIndex];

            return [timeSensor ?.[_active]];
         },
         Function .prototype,
         "bool",
         true
      );

      this .engine .registerJsonPointer (
         `/animations/${numAnimations}/extensions/KHR_interactivity/minTime`,
         () => [0],
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/animations/${numAnimations}/extensions/KHR_interactivity/maxTime`,
         (pointer) =>
         {
            const
               animationIndex = +pointer .match (/^\/animations\/(\d+)\//) [1],
               timeSensor     = this .animations [animationIndex];

            return [timeSensor ?.getMetaData ("Interactivity/cycleInterval") [0] ?? 0];
         },
         Function .prototype,
         "float",
         true
      );

      // The playhead returns a number between 0 and maxTime

      this .engine .registerJsonPointer (
         `/animations/${numAnimations}/extensions/KHR_interactivity/playhead`,
         (pointer) =>
         {
            const
               animationIndex = +pointer .match (/^\/animations\/(\d+)\//) [1],
               timeSensor     = this .animations [animationIndex];

            if (!timeSensor)
               return [0];

            return [timeSensor ._fraction_changed .getValue ()
               * (timeSensor .getMetaData ("Interactivity/cycleInterval") [0] ?? 0)];
         },
         Function .prototype,
         "float",
         true
      );

      // The virtual playhead return the current time on the infinite timeline. Can be negative or larger than maxTime

      this .engine .registerJsonPointer (
         `/animations/${numAnimations}/extensions/KHR_interactivity/virtualPlayhead`,
         (pointer) =>
         {
            const
               animationIndex = +pointer .match (/^\/animations\/(\d+)\//) [1],
               timeSensor     = this .animations [animationIndex];

            if (!timeSensor)
               return [0];

            const reverse = timeSensor ._reverse .getValue () ? -1 : 1;

            return [Math .max (timeSensor ._elapsedTime .getValue (), 0) * reverse];
         },
         Function .prototype,
         "float",
         true
      );
   },
   set_nodes__ ()
   {
      this .world = null;

      this .animations .length = 0;

      this .transformNodes .clear ();
      this .parents        .clear ();
      this .pointers       .clear ();
      this .cache          .clear ();

      for (const node of this ._nodes)
      {
         const innerNode = X3DCast (X3DConstants .X3DNode, node);

         if (!innerNode)
            continue;

         const pointers = innerNode .getMetaData ("Interactivity/pointer");

         for (const pointer of pointers)
            this .pointers .set (pointer, innerNode);

         const type = innerNode .getType ();

         for (let t = type .length - 1; t >= 0; -- t)
         {
            switch (type [t])
            {
               case X3DConstants .TimeSensor:
               {
                  const animationIndex = innerNode .getMetaData ("Interactivity/animation") [0] ?? -1;

                  if (animationIndex >= 0)
                     this .animations [animationIndex] = innerNode;

                  break;
               }
               case X3DConstants .X3DTransformMatrix3DNode:
               {
                  const nodeIndex = innerNode .getMetaData ("Interactivity/node") [0] ?? -1;

                  if (nodeIndex >= 0)
                  {
                     this .transformNodes .set (nodeIndex, innerNode);

                     for (const child of innerNode ._children)
                     {
                        const childNode = X3DCast (X3DConstants .X3DTransformMatrix3DNode, child);

                        if (childNode)
                           this .parents .set (childNode, nodeIndex);
                     }
                  }

                  break;
               }
               default:
                  continue;
            }

            break;
         }
      }

      // Add special animation pointer.

      this .set_animations__ ();

      // Determine number of special pointers.

      let
         numScenes     = -1,
         numCameras    = -1,
         numMaterials  = -1,
         numMeshes     = -1,
         numPrimitives = -1,
         numNodes      = -1,
         numWeights    = 0,
         numSkins      = -1,
         numJoints     = 0;

      for (const [key, node] of this .pointers)
      {
         const indexMatch = key .match (/^\/(scenes|cameras|materials|meshes|nodes|skins)\/(\d+)/);

         if (indexMatch)
         {
            const index = +indexMatch [2];

            switch (indexMatch [1])
            {
               case "scenes":
               {
                  numScenes = Math .max (numScenes, index);
                  break;
               }
               case "cameras":
               {
                  numCameras = Math .max (numCameras, index);
                  break;
               }
               case "materials":
               {
                  numMaterials = Math .max (numMaterials, index);
                  break;
               }
               case "meshes":
               {
                  numMeshes = Math .max (numMeshes, index);

                  const primitivesMatch = key .match (/^\/meshes\/\d+\/primitives\/(\d+)/);

                  if (primitivesMatch)
                     numPrimitives = Math .max (numPrimitives, +primitivesMatch [1]);

                  break;
               }
               case "nodes":
               {
                  numNodes = Math .max (numNodes, index);

                  if (/^\/nodes\/\d+\/weights$/ .test (key))
                     numWeights = Math .max (numWeights, node ._value ?.length ?? 0);

                  break;
               }
               case "skins":
               {
                  numSkins = Math .max (numSkins, index);

                  if (/^\/skins\/\d+\/joints$/ .test (key))
                     numJoints = Math .max (numJoints, node ._value ?.length ?? 0);

                  break;
               }
            }
         }
      }

      ++ numScenes;
      ++ numCameras;
      ++ numMaterials;
      ++ numMeshes;
      ++ numPrimitives;
      ++ numNodes;
      ++ numSkins;

      const nums = {
         scenes: numScenes,
         cameras: numCameras,
         materials: numMaterials,
         meshes: numMeshes,
         nodes: numNodes,
         skins: numSkins,
      };

      for (const [name, num] of Object .entries (nums))
      {
         // Returns the number of scenes, cameras ...
         this .engine .registerJsonPointer (
            `/${name}.length`,
            () => [num],
            Function .prototype,
            "int",
            true
         );
      }

      // Register scene pointers.

      // Returns the index of the current scene.
      this .engine .registerJsonPointer (
         "/scene",
         () =>
         {
            const scenes = this .pointers .get ("/scenes");

            return [scenes ._whichChoice .getValue ()];
         },
         (pointer, value) =>
         {
            const scenes = this .pointers .get ("/scenes");

            return [scenes ._whichChoice .setValue (value)];
         },
         "int",
         false
      );

      this .engine .registerJsonPointer (
         `/scenes/${numScenes}/nodes.length`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  sceneIndex = +pointer .match (/^\/scenes\/(\d+)\//) [1],
                  scene      = this .pointers .get (`/scenes/${sceneIndex}`);

               return [scene ?._children .length ?? 0];
            });
         },
         Function .prototype,
         "int",
         true
      );

      this .engine .registerJsonPointer (
         `/scenes/${numScenes}/nodes/${numNodes}`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  node      = this .pointers .get (pointer),
                  nodeIndex = node .getMetaData ("Interactivity/node") [0] ?? -1;

               if (nodeIndex >= 0)
                  return [`/nodes/${nodeIndex}`];

               return [undefined];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      // Register camera pointers.

      // Register pointers for the active camera.

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/position`,
         () =>
         {
            const viewpointNode = this .getBrowser () .getActiveViewpoint ();

            if (!viewpointNode)
               return [NaN, NaN, NaN];

            viewpointNode .getCameraSpaceMatrix () .getTransform (this .Vector3);

            return [... this .Vector3];
         },
         Function .prototype,
         "float3",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/rotation`,
         () =>
         {
            const viewpointNode = this .getBrowser () .getActiveViewpoint ();

            if (!viewpointNode)
               return [NaN, NaN, NaN, NaN];

            viewpointNode .getCameraSpaceMatrix () .getTransform (null, this .Rotation4);

            return [... this .Rotation4 .getQuaternion (this .Quaternion)];
         },
         Function .prototype,
         "float4",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/perspective/yfov`,
         () =>
         {
            const viewpointNode = this .getBrowser () .getActiveViewpoint ();

            if (viewpointNode ?.getType () .includes (X3DConstants .OrthoViewpoint) ?? true)
               return [NaN];

            return [viewpointNode .getUserFieldOfView ()];
         },
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/perspective/znear`,
         () =>
         {
            const
               browser       = this .getBrowser (),
               viewpointNode = browser .getActiveViewpoint ();

            if (viewpointNode ?.getType () .includes (X3DConstants .OrthoViewpoint) ?? true)
               return [NaN];

            return [viewpointNode .getNearDistance (browser .getActiveNavigationInfo ())];
         },
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/perspective/zfar`,
         () =>
         {
            const
               browser       = this .getBrowser (),
               viewpointNode = browser .getActiveViewpoint ();

            if (viewpointNode ?.getType () .includes (X3DConstants .OrthoViewpoint) ?? true)
               return [NaN];

            return [viewpointNode .getFarDistance (browser .getActiveNavigationInfo ())];
         },
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/perspective/aspectRatio`,
         () =>
         {
            const layerNode = this .getBrowser () .getActiveLayer ();

            if (!layerNode)
               return [NaN];

            const viewport = layerNode .getViewport () .getRectangle ();

            return [viewport [2] / viewport [3]];
         },
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/orthographic/znear`,
         () =>
         {
            const
               browser       = this .getBrowser (),
               viewpointNode = browser .getActiveViewpoint ();

            if (!viewpointNode ?.getType () .includes (X3DConstants .OrthoViewpoint))
               return [NaN];

            return [viewpointNode .getNearDistance (browser .getActiveNavigationInfo ())];
         },
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/orthographic/zfar`,
         () =>
         {
            const
               browser       = this .getBrowser (),
               viewpointNode = browser .getActiveViewpoint ();

            if (!viewpointNode ?.getType () .includes (X3DConstants .OrthoViewpoint))
               return [NaN];

            return [viewpointNode .getFarDistance (browser .getActiveNavigationInfo ())];
         },
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/orthographic/xmag`,
         () =>
         {
            const viewpointNode = this .getBrowser () .getActiveViewpoint ();

            if (!viewpointNode ?.getType () .includes (X3DConstants .OrthoViewpoint))
               return [NaN];

            return [viewpointNode .getUserSizeX () / 2];
         },
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/orthographic/ymag`,
         () =>
         {
            const viewpointNode = this .getBrowser () .getActiveViewpoint ();

            if (!viewpointNode ?.getType () .includes (X3DConstants .OrthoViewpoint))
               return [NaN];

            return [viewpointNode .getUserSizeY () / 2];
         },
         Function .prototype,
         "float",
         true
      );

      this .engine .registerJsonPointer (
         `/extensions/KHR_interactivity/activeCamera/orthographic/aspectRatio`,
         () =>
         {
            const layerNode = this .getBrowser () .getActiveLayer ();

            if (!layerNode)
               return [NaN];

            const viewport = layerNode .getViewport () .getRectangle ();

            return [viewport [2] / viewport [3]];
         },
         Function .prototype,
         "float",
         true
      );

      // Register mesh pointers.

      // Returns the number of mesh primitives.
      this .engine .registerJsonPointer (
         `/meshes/${numMeshes}/primitives.length`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {

               const
                  meshIndex     = +pointer .match (/^\/meshes\/(\d+)\//) [1],
                  regex         = new RegExp (`^\\/meshes\\/${meshIndex}\\/primitives\\/(\\d+)`),
                  numPrimitives = Array .from (this .pointers .keys (), key => key .match (regex) ?.[1] ?? -1)
                     .reduce ((p, c) => Math .max (p, c), -1) + 1;

               return [numPrimitives];
            });
         },
         Function .prototype,
         "int",
         true
      );

      // Returns the material index of the mesh.
      this .engine .registerJsonPointer (
         `/meshes/${numMeshes}/primitives/${numPrimitives}/material`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  materialNode  = this .pointers .get (pointer),
                  materialIndex = materialNode .getMetaData ("Interactivity/material") [0] ?? -1;

               return [`/materials/${materialIndex}`];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      // Register node pointers.

      // Returns the parent node of the node.
      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/parent`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  nodeIndex       = +pointer .match (/^\/nodes\/(\d+)\//) [1],
                  parentNodeIndex = this .getParentNodeIndex (nodeIndex);

               if (parentNodeIndex !== undefined)
                  return [`/nodes/${parentNodeIndex}`];

               return [undefined];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      // Returns the number of child nodes.
      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/children.length`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  nodeIndex = +pointer .match (/^\/nodes\/(\d+)\//) [1],
                  node      = this .transformNodes .get (nodeIndex);

               const numChildren = node ?._children
                  .reduce ((count, child) => count + !!child ?.getValue () .getType ()
                     .includes (X3DConstants .X3DTransformMatrix3DNode), 0);

               return [numChildren ?? 0];
            });
         },
         Function .prototype,
         "int",
         true
      );

      // Returns the child node of the node.
      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/children/${numNodes}`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  match      = pointer .match (/^\/nodes\/(\d+)\/children\/(\d+)/),
                  nodeIndex  = +match [1],
                  childIndex = +match [2],
                  node       = this .transformNodes .get (nodeIndex);

               const children = node ._children .flatMap (child => child ?.getValue ())
                  .filter (childNode => childNode ?.getType ()
                     .includes (X3DConstants .X3DTransformMatrix3DNode));

               const
                  childNode      = children [childIndex],
                  childNodeIndex = childNode ?.getMetaData ("Interactivity/node") [0] ?? -1;

               if (childNodeIndex >= 0)
                  return [`/nodes/${childNodeIndex}`];

               return [undefined];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/matrix`,
         (pointer) =>
         {
            // if (DEVELOPMENT)
            //    console .log ("get", pointer);

            const node = this .pointers .get (pointer);

            return [... this .getMatrix (node)];
         },
         Function .prototype,
         "float4x4",
         true
      );

      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/globalMatrix`,
         (pointer) =>
         {
            // if (DEVELOPMENT)
            //    console .log ("get", pointer);

            const
               node      = this .pointers .get (pointer),
               nodeIndex = node .getMetaData ("Interactivity/node") [0] ?? -1;

            return [... this .getModelMatrix (nodeIndex, this .Matrix4 .set ())];
         },
         Function .prototype,
         "float4x4",
         true
      );

      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/camera`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  node        = this .pointers .get (pointer),
                  cameraIndex = node .getMetaData ("Interactivity/camera") [0] ?? -1;

               if (cameraIndex >= 0)
                  return [`/cameras/${cameraIndex}`];

               return [undefined];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/mesh`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  nodeIndex = +pointer .match (/^\/nodes\/(\d+)\//) [1],
                  node      = this .transformNodes .get (nodeIndex),
                  meshIndex = node .getMetaData ("Interactivity/mesh") [0] ?? -1;

               if (meshIndex >= 0)
                  return [`/meshes/${meshIndex}`];

               return [undefined];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/skin`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  nodeIndex = +pointer .match (/^\/nodes\/(\d+)\//) [1],
                  node      = this .transformNodes .get (nodeIndex),
                  skinIndex = node .getMetaData ("Interactivity/skin") [0] ?? -1;

               if (skinIndex >= 0)
                  return [`/skins/${skinIndex}`];

               return [undefined];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/extensions/KHR_lights_punctual/light`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  node       = this .pointers .get (pointer),
                  lightIndex = node .getMetaData ("Interactivity/light") [0] ?? -1;

               if (lightIndex >= 0)
                  return [`/extensions/KHR_lights_punctual/lights/${lightIndex}`];

               return [undefined];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      // // Register pointers for the node weights.

      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/weights.length`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  nodePointer = pointer .match (/^\/nodes\/\d+\/weights/) [0],
                  weightsNode = this .pointers .get (nodePointer);

               if (weightsNode)
                  return [weightsNode ._value .length];
            });
         },
         Function .prototype,
         "int",
         true
      );

      this .engine .registerJsonPointer (
         `/nodes/${numNodes}/weights/${numWeights}`,
         (pointer) =>
         {
            const weights = this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  nodePointer = pointer .match (/^\/nodes\/\d+\/weights/) [0],
                  weightsNode = this .pointers .get (nodePointer);

               return weightsNode ?._value;
            });

            if (!weights)
               return;

            const index = +pointer .match (/\d+$/) [0];

            if (index >= weights .length)
               return;

            return [weights [index]];
         },
         (pointer, value) =>
         {
            const weights = this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  nodePointer = pointer .match (/^\/nodes\/\d+\/weights/) [0],
                  weightsNode = this .pointers .get (nodePointer);

               return weightsNode ?._value;
            });

            if (!weights)
               return;

            const index = +pointer .match (/\d+$/) [0];

            if (index >= weights .length)
               return;

            weights [index] = value;
         },
         "float",
         false
      );

      // Register pointers for the skin skeleton.

      this .engine .registerJsonPointer (
         `/skins/${numSkins}/skeleton`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  skeletonNode = this .pointers .get (pointer),
                  nodeIndex    = skeletonNode ?._value [0];

               if (nodeIndex === undefined)
                  return [undefined];

               return [`/nodes/${nodeIndex}`];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      // Register pointers for the skin joints.

      this .engine .registerJsonPointer (
         `/skins/${numSkins}/joints.length`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  skinIndex  = pointer .match (/^(\/skins\/\d+\/joints)/) [1],
                  jointsNode = this .pointers .get (skinIndex);

               if (jointsNode)
                  return [jointsNode ._value .length];
            });
         },
         Function .prototype,
         "int",
         true
      );

      this .engine .registerJsonPointer (
         `/skins/${numSkins}/joints/${numJoints}`,
         (pointer) =>
         {
            return this .cache .getOrInsertComputed (pointer, () =>
            {
               const
                  skinIndex  = pointer .match (/^(\/skins\/(\d+)\/joints)\/(\d+)/),
                  jointsNode = this .pointers .get (skinIndex [1]),
                  nodeIndex  = jointsNode ?._value [skinIndex [2]];

               if (nodeIndex === undefined)
                  return [undefined];

               return [`/nodes/${nodeIndex}`];
            });
         },
         Function .prototype,
         "ref",
         true
      );

      // console .log (this .engine .getPathValue ("/skins/0/joints/0"));

      // Register common node pointers.

      const pointers = new Map (Array .from (this .pointers, ([pointer, node]) =>
      {
         return [
            pointer .replace (/^\/([^/]+)\/\d+\//, (m, p1) => `/${p1}/${nums [p1] ?? 0}/`),
            node,
         ];
      }));

      pointers .delete (`/nodes/${numNodes}/matrix`);
      pointers .delete (`/nodes/${numNodes}/globalMatrix`);
      pointers .delete (`/skins/${numSkins}/skeleton`);

      for (const [pointer, node] of pointers)
         this .registerJsonPointer (pointer, node);

      // DEBUG
      // console .log (this .engine .getPathValue ("/nodes/75/translation"));
   },
   registerJsonPointer (pointer, node)
   {
      // Register getter and setter for the property.

      if (/^\/(?:scenes\/)|(?:scenes|cameras|materials|meshes)\/\d+$|\/(?:scenes|camera|material)$/ .test (pointer))
         return;

      const
         field     = node .getField (GLTFPointerAliases .getAlias (pointer, node)),
         baseColor = GLTFPointerAliases .isBaseColor (node, field),
         type      = baseColor ? "float4" : Types .get (field .getType ());

      if (!type)
         return;

      const writable = field .isWritable ();

      this .engine .registerJsonPointer (
         pointer,
         field .isReadable () ? (pointer) =>
         {
            // if (DEVELOPMENT)
            //    console .log ("get", pointer);

            const [node, field, flags] = this .cache
               .getOrInsertComputed (pointer, () => this .getFieldFromPointer (pointer));

            if (!node)
               return;

            switch (field .getType ())
            {
               case X3DConstants .SFBool:
                  return flags === SOLID_FLAG ? [!field .getValue ()] : [field .getValue ()];
               case X3DConstants .SFDouble:
               case X3DConstants .SFFloat:
               case X3DConstants .SFInt32:
               case X3DConstants .SFTime:
                  return [field .getValue ()];
               case X3DConstants .SFColor:
               {
                  switch (flags)
                  {
                     case BASE_COLOR_FLAG:
                        return [... field, 1 - node ._transparency .getValue ()];
                     case SPECULAR_COLOR_FLAG:
                        return [... this .Vector3 .set (... field) .multiply (node ._specularStrength .getValue ())];
                     default:
                        return [... field];
                  }
               }
               case X3DConstants .SFRotation:
                  return [... field .getValue () .getQuaternion (this .Quaternion)];
               default:
                  return [... field];
            }
         } : Function .prototype,
         writable ? (pointer, value) =>
         {
            const [node, field, flags] = this .cache
               .getOrInsertComputed (pointer, () => this .getFieldFromPointer (pointer));

            if (!node)
               return;

            // if (DEVELOPMENT)
            //    console .log ("set", pointer, field .getName (), value);

            switch (field .getType ())
            {
               case X3DConstants .SFBool:
                  field .setValue (flags === SOLID_FLAG ? !value : value);
                  break;
               case X3DConstants .SFDouble:
               case X3DConstants .SFFloat:
               case X3DConstants .SFInt32:
               case X3DConstants .SFTime:
                  field .setValue (value);
                  break;
               case X3DConstants .SFColor:
               {
                  field .setValue (this .Color3 .set (... value));

                  switch (flags)
                  {
                     case BASE_COLOR_FLAG:
                     {
                        field .setValue (this .Color3 .set (... value));
                        node ._transparency .setValue (1 - value [3]);
                        break;
                     }
                     case SPECULAR_COLOR_FLAG:
                     {
                        const specularStrength = Math .max (... value, 1);

                        this .Vector3 .set (... value) .divide (specularStrength);

                        field .setValue (this .Color3 .set (... this .Vector3));
                        node ._specularStrength .setValue (specularStrength);
                        break;
                     }
                     default:
                     {
                        field .setValue (this .Color3 .set (... value));
                        break;
                     }
                  }

                  break;
               }
               case X3DConstants .SFColorRGBA:
                  field .setValue (this .Color4 .set (... value));
                  break;
               case X3DConstants .SFMatrix3d:
               case X3DConstants .SFMatrix3f:
                  field .setValue (this .Matrix3 .set (... value));
                  break;
               case X3DConstants .SFMatrix4d:
               case X3DConstants .SFMatrix4f:
                  field .setValue (this .Matrix4 .set (... value));
                  break;
               case X3DConstants .SFQuaternion:
                  field .setValue (this .Quaternion .set (... value));
                  break;
               case X3DConstants .SFRotation:
                  field .setQuaternion (this .Quaternion .set (... value));
                  break;
               case X3DConstants .SFVec2d:
               case X3DConstants .SFVec2f:
                  field .setValue (this .Vector2 .set (... value));
                  break;
               case X3DConstants .SFVec3d:
               case X3DConstants .SFVec3f:
                  field .setValue (this .Vector3 .set (... value));
                  break;
               case X3DConstants .SFVec4d:
               case X3DConstants .SFVec4f:
                  field .setValue (this .Vector4 .set (... value));
                  break;
            }
         } : Function .prototype,
         type,
         !writable // read-only
      );
   },
   getFieldFromPointer (pointer)
   {
      const node = this .pointers .get (pointer);

      if (!node)
         return [ ];

      const field = node .getField (GLTFPointerAliases .getAlias (pointer, node));

      let flags;

      if (GLTFPointerAliases .isBaseColor (node, field))
         flags = BASE_COLOR_FLAG;
      else if (GLTFPointerAliases .isSpecularColor (node, field))
         flags = SPECULAR_COLOR_FLAG;
      else if (field .getName () === "solid")
         flags = SOLID_FLAG;

      return [node, field, flags];
   },
   set_pointing__ ()
   {
      const
         browser     = this .getBrowser (),
         hit         = browser .getHit (),
         parentNode  = hit .parentNode,
         parentIndex = parentNode ?.getMetaData ("Interactivity/node") [0];

      // if (DEVELOPMENT)
      //    browser .println (hit .type, parentIndex);

      switch (hit .type)
      {
         case PointingType .MOVE:
         {
            this .engine .hoverOn (parentIndex, 0);
            break;
         }
         case PointingType .PRESS:
         {
            if (parentIndex === undefined)
               break;

            // Prevent cursor changes.
            hit .interactivity = true;
            break;
         }
         case PointingType .RELEASE:
         {
            if (parentIndex === undefined)
               break;

            // Prevent dblclick.
            hit .interactivity = true;

            const selectionPoint = this .Matrix4
               .assign (hit .modelViewMatrix)
               .inverse ()
               .multRight (parentNode .getMatrix ())
               .multVecMatrix (hit .point .copy ());

            const selectionRayOrigin = this .Matrix4
               .multVecMatrix (hit .ray .point .copy ());

            this .engine .select (parentIndex, 0, [... selectionPoint], [... selectionRayOrigin]);
            break;
         }
      }
   },
   getWorld ()
   {
      return this .world ??= {
         animations: new Array (this .animations .length),
      };
   },
   startAnimation (animationIndex, startTime, stopTime, speed, endCallback)
   {
      const timeSensor = this .animations [animationIndex];

      if (!timeSensor)
         return;

      const
         currentTime    = Date .now () / 1_000,
         cycleInterval  = timeSensor .getMetaData ("Interactivity/cycleInterval") [0] ?? 1,
         signedDuration = (stopTime - startTime) % cycleInterval;

      if (startTime < 0 || startTime > cycleInterval)
         startTime = Algorithm .interval (startTime, 0, cycleInterval);

      if (Number .isFinite (stopTime))
      {
         if (stopTime < 0 || stopTime > cycleInterval)
            stopTime = startTime + signedDuration;
      }

      const
         duration = Math .abs (signedDuration),
         reverse  = stopTime < startTime;

      // if (DEVELOPMENT)
      //    console .log ("start", animationIndex, startTime, stopTime, cycleInterval, startTime === stopTime)

      timeSensor ._cycleInterval = cycleInterval / speed;
      timeSensor ._reverse       = reverse;
      timeSensor ._range [0]     = startTime / cycleInterval;
      timeSensor ._startTime     = currentTime;

      if (Number .isFinite (duration))
      {
         timeSensor ._range [2] = stopTime / cycleInterval;

         if (reverse)
            timeSensor ._range [2] = 1 - timeSensor ._range [2];
      }
      else
      {
         timeSensor ._loop = true;
      }

      timeSensor [_active]       = true;
      timeSensor [_doneCallback] = endCallback;

      timeSensor ._isActive .addFieldCallback (_animation, value =>
      {
         if (value)
            return;

         timeSensor ._isActive .removeFieldCallback (_animation);

         timeSensor [_active] = false;

         timeSensor ._cycleInterval = cycleInterval;
         timeSensor ._loop          = false;
         timeSensor ._range         = [0, 0, 1];

         timeSensor [_doneCallback] ?.();

         // if (DEVELOPMENT)
         //    console .log ("start done", animationIndex, timeSensor ._fraction_changed .getValue ())
      });
   },
   stopAnimation (animationIndex)
   {
      const timeSensor = this .animations [animationIndex];

      if (!timeSensor)
         return;

      // if (DEVELOPMENT)
      //    console .log ("stop", animationIndex)

      timeSensor ._stopTime = Date .now () / 1_000;

      timeSensor [_doneCallback] = undefined;
   },
   stopAnimationAt (animationIndex, stopTime, stopCallback)
   {
      const timeSensor = this .animations [animationIndex];

      if (!timeSensor)
         return;

      if (!timeSensor [_active])
         return;

      const cycleInterval = timeSensor .getMetaData ("Interactivity/cycleInterval") [0] ?? 1;

      if (stopTime >= cycleInterval)
         return;

      timeSensor ._range [2] = stopTime / cycleInterval;

      timeSensor [_doneCallback] = stopCallback;

      // if (DEVELOPMENT)
      //    console .log ("stop at", animationIndex, stopTime)
   },
   getParentNodeIndex (nodeIndex)
   {
      return this .parents .get (this .transformNodes .get (nodeIndex));
   },
   getModelMatrix (nodeIndex, modelMatrix)
   {
      let node;

      while ((node = this .transformNodes .get (nodeIndex)))
      {
         modelMatrix .multRight (this .getMatrix (node));

         nodeIndex = this .parents .get (node);
      }

      return modelMatrix;
   },
   getMatrix: (() =>
   {
      const matrix = new Matrix4 ();

      return function (node)
      {
         return matrix .setTransform (node ._translation .getValue (),
                                      node ._rotation .getValue (),
                                      node ._scale .getValue (),
                                      node ._scaleOrientation .getValue (),
                                      node ._center .getValue ());
      };
   })(),
});

Object .defineProperties (BehaviorEngine,
{
   ... X3DNode .getStaticProperties ("BehaviorEngine", "X_ITE", 1, "children", "4.1"),
   fieldDefinitions:
   {
      value: new FieldDefinitionArray ([
         new X3DFieldDefinition (X3DConstants .inputOutput, "metadata", new Fields .SFNode ()),
         new X3DFieldDefinition (X3DConstants .inputOutput, "enabled",  new Fields .SFBool (true)),
         new X3DFieldDefinition (X3DConstants .inputOutput, "version",  new Fields .SFString ("2.1")),
         new X3DFieldDefinition (X3DConstants .inputOutput, "graph",    new Fields .SFInt32 (-1)),
         new X3DFieldDefinition (X3DConstants .inputOutput, "graphs",   new Fields .MFString ()),
         new X3DFieldDefinition (X3DConstants .inputOutput, "nodes",    new Fields .MFNode ()),
      ]),
      enumerable: true,
   },
});

export default BehaviorEngine;
