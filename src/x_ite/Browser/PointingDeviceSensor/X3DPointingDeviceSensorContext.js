import PointingDevice from "./PointingDevice.js";
import PointingBuffer from "../../Rendering/PointingBuffer.js";
import Fields         from "../../Fields.js";
import X3DConstants   from "../../Base/X3DConstants.js";
import TraverseType   from "../../Rendering/TraverseType.js";
import PointingType   from "./PointingType.js";
import Vector2        from "../../../standard/Math/Numbers/Vector2.js";
import Vector3        from "../../../standard/Math/Numbers/Vector3.js";
import Vector4        from "../../../standard/Math/Numbers/Vector4.js";
import Line3          from "../../../standard/Math/Geometry/Line3.js";
import Matrix4        from "../../../standard/Math/Numbers/Matrix4.js";
import StopWatch      from "../../../standard/Time/StopWatch.js";

const
   _pointingDevice            = Symbol (),
   _pointingDeviceSensorNodes = Symbol (),
   _cursorTypes               = Symbol (),
   _cursorType                = Symbol (),
   _pointer                   = Symbol (),
   _hit                       = Symbol (),
   _currentHit                = Symbol (),
   _sensors                   = Symbol (),
   _overSensors               = Symbol (),
   _activeSensors             = Symbol (),
   _pointingLayer             = Symbol (),
   _pointingTime              = Symbol (),
   _pointingBuffer            = Symbol (),
   _pointingShaders           = Symbol (),
   _inputSource               = Symbol (),
   _id                        = Symbol (),
   _pointingContexts          = Symbol (),
   _processEvents             = Symbol .for ("X_ITE.X3DRoutingContext.processEvents");

function X3DPointingDeviceSensorContext ()
{
   this .addChildObjects (X3DConstants .outputOnly, "pointingEvents", new Fields .SFTime ());

   this [_pointingDevice]            = new PointingDevice (this .getPrivateScene ());
   this [_pointingDeviceSensorNodes] = new Set ();
   this [_pointer]                   = new Vector2 ();
   this [_sensors]                   = [ ];
   this [_overSensors]               = new Map ();
   this [_activeSensors]             = new Map ();
   this [_pointingTime]              = new StopWatch ();
   this [_pointingBuffer]            = new PointingBuffer ({ browser: this });
   this [_pointingShaders]           = new Map ();
   this [_pointingContexts]          = [ ];

   this [_hit] = {
      id: 0,
      interactivity: false,
      pointer: new Vector2 (),
      ray: new Line3 (),
      sensors: new Map (),
      viewMatrix: new Matrix4 (), // Used by SnapTool.
      modelViewMatrix: new Matrix4 (),
      point: new Vector3 (),
      normal: new Vector3 (), // Must be normalized if used.
      texCoord: new Vector4 (),
      layerNode: null,
      pointingLayerNode: null,
      shapeNode: null,
      copy ()
      {
         return {
            id: this .id,
            interactivity: false,
            pointer: this .pointer .copy (),
            ray: this .ray .copy (),
            sensors: new Map (this .sensors),
            viewMatrix: this .viewMatrix .copy (),
            modelViewMatrix: this .modelViewMatrix .copy (),
            point: this .point .copy (),
            normal: this .normal .copy (),
            texCoord: this .texCoord .copy (),
            layerNode: this .layerNode,
            pointingLayerNode: this .pointingLayerNode,
            shapeNode: this .shapeNode,
            copy: this .copy,
         };
      },
   };

   this [_currentHit] = this [_hit];
}

Object .assign (X3DPointingDeviceSensorContext .prototype,
{
   initialize ()
   {
      this .setCursor ("DEFAULT");

      this [_pointingDevice] .setup ();
   },
   getPointingTime ()
   {
      return this [_pointingTime];
   },
   addPointingDeviceSensor (node)
   {
      this [_pointingDeviceSensorNodes] .add (node);
   },
   removePointingDeviceSensor (node)
   {
      this [_pointingDeviceSensorNodes] .delete (node);
   },
   setCursors (cursorTypes)
   {
      this [_cursorTypes] = cursorTypes;

      this .updateCursor ();
   },
   setCursor (cursorType)
   {
      if (cursorType === this [_cursorType])
         return;

      this [_cursorType] = cursorType;

      this .updateCursor ();
   },
   updateCursor ()
   {
      const
         cursorType = this .getDisplayLoadCount () ? "WAIT" : this [_cursorType],
         css        = this [_cursorTypes] ?.[cursorType] ?? cursorType .toLowerCase ();

      this .getSurface () .style .cursor = css;
   },
   copyEvent (event)
   {
      const copy = { };

      for (const key in event)
      {
         const value = event [key];

         copy [key] = typeof value === "function" ? value .bind (event) : value;
      }

      return copy;
   },
   getHit ()
   {
      return this [_currentHit];
   },
   getPointer ()
   {
      return this [_pointer];
   },
   getPointerFromEvent ({ pageX, pageY })
   {
      const
         rect     = this .getSurface () .getBoundingClientRect (),
         viewport = this .getViewport (),
         x        =      (pageX - (rect .left + window .scrollX)) / rect .width   * viewport [2],
         y        = (1 - (pageY - (rect .top  + window .scrollY)) / rect .height) * viewport [3];

      return new Vector2 (x, y);
   },
   isPointerInRectangle (rectangle, pointer = this [_pointer])
   {
      return pointer .x >= rectangle .x &&
             pointer .x <= rectangle .x + rectangle .z &&
             pointer .y >= rectangle .y &&
             pointer .y <= rectangle .y + rectangle .w;
   },
   getPointingInputSource ()
   {
      return this [_inputSource];
   },
   getPointingLayer ()
   {
      return this [_pointingLayer];
   },
   addSensor (sensor)
   {
      this [_sensors] .push (sensor);
   },
   addPointingShape (pointingContext)
   {
      // Support multiple layers.

      const id = ++ this [_id];

      this [_pointingContexts] [id] = pointingContext;

      return id;
   },
   pointingEvents ()
   {
      return this ._pointingEvents;
   },
   buttonPressEvent (x, y, hit = this [_hit])
   {
      if (!this [_pointingDeviceSensorNodes] .size)
         return false;

      // Must advance time, because event are later processed.
      this .advanceOnlyTime ();

      if (hit === this [_hit])
         this .touch (PointingType .PRESS, x, y);
      else // WebXR
         hit .type = PointingType .PRESS;

      if (!hit .id)
         return false;

      hit .pointingLayerNode = hit .layerNode;

      for (const [node, sensor] of hit .sensors)
      {
         if (this [_activeSensors] .has (node))
            continue;

         this [_overSensors]   .set (node, sensor);
         this [_activeSensors] .set (node, sensor);

         sensor .set_active__ (true, hit);
      }

      // Immediately process events to be able
      // to do audio and window.open stuff.
      this .addTaintedField (this ._pointingEvents);
      this [_processEvents] ();

      return !! hit .sensors .size;
   },
   buttonReleaseEvent (x, y, hit = this [_hit])
   {
      hit .pointingLayerNode = null;

      if (!this [_pointingDeviceSensorNodes] .size)
         return;

      // Must advance time, because events are later processed.
      this .advanceOnlyTime ();

      if (hit === this [_hit])
         this .touch (PointingType .RELEASE, x, y);
      else // WebXR
         hit .type = PointingType .RELEASE;

      // Must advance time, because event are later processed.
      this .advanceOnlyTime ();

      for (const [node, sensor] of this [_activeSensors])
      {
         if (sensor .hit !== hit)
            continue;

         this [_activeSensors] .delete (node);

         sensor .set_active__ (false, hit);
      }

      // Immediately process events to be able
      // to do audio and window.open stuff.
      this .addTaintedField (this ._pointingEvents);
      this [_processEvents] ();

      return !! hit .sensors .size;
   },
   motionNotifyEvent (x, y, hit = this [_hit])
   {
      if (!this [_pointingDeviceSensorNodes] .size)
         return false;

      // Must advance time, because events are later processed.
      this .advanceOnlyTime ();

      if (hit === this [_hit])
         this .touch (PointingType .MOVE, x, y);
      else // WebXR
         hit .type = PointingType .MOVE;

      this .motion (hit);

      // Immediately process events to be able
      // to do audio and window.open stuff.
      this .addTaintedField (this ._pointingEvents);
      this [_processEvents] ();

      return !! hit .sensors .size;
   },
   leaveNotifyEvent ()
   { },
   touch (type, x, y, hit = this [_hit], inputSource = null)
   {
      if (Boolean (this .getPose ()) !== Boolean (inputSource))
         return false;

      this [_pointingTime] .start ();

      // Pick.

      hit .type          = type;
      hit .interactivity = false;

      this [_currentHit]    = hit;
      this [_inputSource]   = inputSource;
      this [_pointingLayer] = hit .pointingLayerNode;
      this [_id]            = 0;

      this [_pointer] .assign (hit .pointer .set (x, y));
      this [_pointingBuffer] .bind ();

      this .getWorld () .traverse (TraverseType .POINTER);

      this [_pointingBuffer] .getHit (hit);

      hit .sensors .clear ();

      if (Number .isInteger (hit .id) && hit .id > 0 && hit .id <= this [_id])
      {
         const
            { renderObject, sensors, modelViewMatrix, parentNode, shapeNode } = this [_pointingContexts] [hit .id],
            geometryContext = shapeNode .getGeometryContext ();

         hit .ray .assign (renderObject .getHitRay ());

         for (const sensor of sensors)
         {
            sensor .hit = hit;
            hit .sensors .set (sensor .node, sensor);
         }

         hit .layerNode  = renderObject;
         hit .parentNode = parentNode;
         hit .shapeNode  = shapeNode;

         hit .viewMatrix      .assign (renderObject .getViewpoint () .getViewMatrix ());
         hit .modelViewMatrix .assign (modelViewMatrix);

         // A ParticleSystem has only a geometry context.
         // Hit normal must be normalized if used.

         if (geometryContext .hasNormals)
            hit .modelViewMatrix .submatrix .inverse () .multMatrixVec (hit .normal);
         else
            hit .normal .assign (Vector3 .Z_AXIS);
      }
      else
      {
         hit .id = 0;

         if (hit .pointingLayerNode)
            hit .ray .assign (hit .pointingLayerNode .getHitRay ());

         hit .layerNode  = null;
         hit .parentNode = null;
         hit .shapeNode  = null;

         hit .viewMatrix      .assign (Matrix4 .IDENTITY);
         hit .modelViewMatrix .assign (Matrix4 .IDENTITY);
      }

      // Dispose unused sensors.

      for (const sensor of this [_sensors])
      {
         if (sensor .hit)
            continue;

         sensor .dispose ();
      }

      this [_sensors] .length = 0;

      // Picking end.

      this [_pointingTime] .stop ();

      return !! hit .id;
   },
   motion (hit = this [_hit])
   {
      // Set isOver to FALSE for appropriate nodes

      for (const [node, sensor] of this [_overSensors])
      {
         if (sensor .hit !== hit)
            continue;

         if (hit .id && hit .sensors .has (node))
            continue;

         this [_overSensors] .delete (node);

         sensor .set_over__ (false, hit);
      }

      // Set isOver to TRUE for appropriate nodes

      for (const [node, sensor] of hit .sensors)
      {
         const overSensor = this [_overSensors] .get (node);

         if (overSensor && overSensor .hit !== hit)
            continue;

         this [_overSensors] .set (node, sensor);

         sensor .set_over__ (true, hit);
      }

      // Forward motion event to active drag sensor nodes

      for (const sensor of this [_activeSensors] .values ())
      {
         if (sensor .hit !== hit)
            continue;

         sensor .set_motion__ (hit);
      }
   },
   getPointingShader (numClipPlanes, shapeNode, hAnimNode)
   {
      const { geometryType, hasNormals, targetsNode } = shapeNode .getGeometryContext ();

      let key = "";

      key += numClipPlanes; // Could be more than 9.
      key += targetsNode ?.getKey () ?? "[]";
      key += hAnimNode ?.getHAnimKey () ?? "[]";
      key += shapeNode .getShapeKey ();
      key += geometryType;
      key += hasNormals ? 1 : 0;

      if (geometryType >= 2)
      {
         key += "0.0.0";
      }
      else
      {
         const appearanceNode = shapeNode .getAppearance ();

         key += appearanceNode .getStyleProperties (geometryType) ?.getStyleKey ();
         key += ".";
         key += appearanceNode .getTextureBits () .toString (16); // Textures for point and line.
         key += ".";
         key += appearanceNode .getMaterial () .getTextureBits () .toString (16); // Textures for point and line.
      }

      return this [_pointingShaders] .get (key)
         ?? this .createPointingShader (key, numClipPlanes, shapeNode, hAnimNode);
   },
   createPointingShader (key, numClipPlanes, shapeNode, hAnimNode)
   {
      const
         appearanceNode  = shapeNode .getAppearance (),
         geometryContext = shapeNode .getGeometryContext (),
         options         = [ ];

      options .push ("X3D_POINTING_PASS");

      if (geometryContext .hasNormals)
         options .push ("X3D_NORMALS");

      if (numClipPlanes)
      {
         options .push ("X3D_CLIP_PLANES");
         options .push ("X3D_NUM_CLIP_PLANES " + numClipPlanes);
      }

      switch (shapeNode .getShapeKey ())
      {
         case 1:
         case 2:
            options .push ("X3D_INSTANCING");
            break;
         case 3:
            options .push ("X3D_INSTANCING", "X3D_INSTANCE_NORMAL");
            break;
      }

      options .push (`X3D_GEOMETRY_${geometryContext .geometryType}D`);

      if (appearanceNode .getStyleProperties (geometryContext .geometryType))
      {
         options .push ("X3D_STYLE_PROPERTIES");

         if (appearanceNode .getStyleProperties (geometryContext .geometryType) .getStyleKey () > 1)
            options .push ("X3D_STYLE_PROPERTIES_TEXTURE");
      }

      if (+appearanceNode .getMaterial () .getTextureBits ())
         options .push ("X3D_MATERIAL_TEXTURES");

      if (+appearanceNode .getTextureBits ())
         options .push ("X3D_TEXTURE");

      geometryContext .targetsNode ?.getShaderOptions (options);
      hAnimNode ?.getShaderOptions (options);

      const shaderNode = shapeNode .createPointingShader ?.(options) ?? this .createShader ({
         name: "Pointing",
         vertexShader: "Pointing",
         fragmentShader: "Pointing",
         options,
         uniforms: [
            "x3d_Id",
            "x3d_Pointer",
         ],
      });

      this [_pointingShaders] .set (key, shaderNode);

      return shaderNode;
   },
});

export default X3DPointingDeviceSensorContext;
