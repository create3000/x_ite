import X3DNode         from "../Core/X3DNode.js";
import X3DGeometryNode from "./X3DGeometryNode.js";
import ViewVolume      from "../../../standard/Math/Geometry/ViewVolume.js";
import Vector2         from "../../../standard/Math/Numbers/Vector2.js";
import Vector4         from "../../../standard/Math/Numbers/Vector4.js";
import Matrix4         from "../../../standard/Math/Numbers/Matrix4.js";

const
   _numLines1            = Symbol (),
   _numLines2            = Symbol (),
   _numLines3            = Symbol (),
   _lineTrianglesBuffer1 = Symbol (),
   _lineTrianglesBuffer2 = Symbol (),
   _lineTrianglesBuffer3 = Symbol ();

const
   PASS1_COORD_INDEX_1_OFFSET = 0,
   PASS1_COORD_INDEX_2_OFFSET = 1 * Uint32Array .BYTES_PER_ELEMENT,
   PASS1_COORD_INDEX_STRIDE   = 2 * Uint32Array .BYTES_PER_ELEMENT,
   PASS1_LENGTH_SO_FAR_OFFSET = 5 * Float32Array .BYTES_PER_ELEMENT,
   PASS1_LENGTH_SO_FAR_STRIDE = 6 * Float32Array .BYTES_PER_ELEMENT,
   PASS1_FOG_DEPTH_1_OFFSET   = 0,
   PASS1_FOG_DEPTH_2_OFFSET   = 1 * Float32Array .BYTES_PER_ELEMENT,
   PASS1_FOG_DEPTH_STRIDE     = 2 * Float32Array .BYTES_PER_ELEMENT,
   PASS1_COLOR_1_OFFSET       = 0,
   PASS1_COLOR_2_OFFSET       = 4 * Float32Array .BYTES_PER_ELEMENT,
   PASS1_COLOR_STRIDE         = 8 * Float32Array .BYTES_PER_ELEMENT,
   PASS1_VERTEX_1_OFFSET      = 0,
   PASS1_VERTEX_2_OFFSET      = 4 * Float32Array .BYTES_PER_ELEMENT,
   PASS1_VERTEX_STRIDE        = 8 * Float32Array .BYTES_PER_ELEMENT;

const
   PASS2_TANGENT_1_OFFSET = 0,
   PASS2_TANGENT_2_OFFSET = 4 * Float32Array .BYTES_PER_ELEMENT,
   PASS2_TANGENT_STRIDE   = 8 * Float32Array .BYTES_PER_ELEMENT,
   PASS2_NORMAL_1_OFFSET  = 0,
   PASS2_NORMAL_2_OFFSET  = 3 * Float32Array .BYTES_PER_ELEMENT,
   PASS2_NORMAL_STRIDE    = 6 * Float32Array .BYTES_PER_ELEMENT;

const
   PASS1_NUM_FLOATS = 17,
   PASS2_NUM_FLOATS = 16,
   PASS3_NUM_FLOATS = 16;

const
   DISPLAY_COORD_INDEX_1_OFFSET = 0,
   DISPLAY_COORD_INDEX_2_OFFSET = 1 * Uint32Array .BYTES_PER_ELEMENT,
   DISPLAY_LENGTH_SO_FAR_OFFSET = 2 * Uint32Array .BYTES_PER_ELEMENT,
   DISPLAY_FOG_COORD_OFFSET     = 3 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_COLOR_OFFSET         = 4 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_VERTEX_OFFSET        = 8 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_OTHER_VERTEX_OFFSET  = 12 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_SIGN_OFFSET          = 16 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_STRIDE               = 17 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_NORMAL_MATRIX_OFFSET = 0,
   DISPLAY_TANGENT_OFFSET       = 9 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_NORMAL_OFFSET        = 13 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_NORMAL_STRIDE        = (9 + 4 + 3) * Float32Array .BYTES_PER_ELEMENT;

function X3DLineGeometryNode (executionContext)
{
   if (!this .getExecutionContext ())
      X3DGeometryNode .call (this, executionContext);

   // Private properties

   const
      browser = this .getBrowser (),
      gl      = browser .getContext ();

   this .lineStipples      = new Float32Array ();
   this .lineStippleBuffer = gl .createBuffer ();

   this .setGeometryType (1);
   this .setSolid (false);
}

Object .assign (Object .setPrototypeOf (X3DLineGeometryNode .prototype, X3DGeometryNode .prototype),
{
   intersectsLine ()
   {
      return false;
   },
   generateTexCoords ()
   {
      // Line stipple support.

      const numLines = this .getVertices () .length / 8;

      if (this .lineStipples .length / 6 === numLines)
         return;

      const gl = this .getBrowser () .getContext ();

      this .lineStipples = new Float32Array (numLines * 6);

      gl .bindBuffer (gl .ARRAY_BUFFER, this .lineStippleBuffer);
      gl .bufferData (gl .ARRAY_BUFFER, this .lineStipples, gl .DYNAMIC_DRAW);
   },
   updateLengthSoFar: (() =>
   {
      const
         modelViewProjectionMatrix = new Matrix4 (),
         point0                    = new Vector4 (),
         point1                    = new Vector4 (),
         projectedPoint0           = new Vector2 (),
         projectedPoint1           = new Vector2 ();

      return function (gl, { viewport, renderObject, modelViewMatrix })
      {
         const
            projectionMatrix = renderObject .getProjectionMatrix () .get (),
            lineStipples     = this .lineStipples,
            vertices         = this .getVertices (),
            numVertices      = vertices .length;

         modelViewProjectionMatrix .assign (modelViewMatrix) .multRight (projectionMatrix);

         let lengthSoFar = 0;

         for (let i = 0, l = 0; i < numVertices; i += 8, l += 6)
         {
            point0 .set (vertices [i],     vertices [i + 1], vertices [i + 2], vertices [i + 3]);
            point1 .set (vertices [i + 4], vertices [i + 5], vertices [i + 6], vertices [i + 7]);

            ViewVolume .projectPointMatrix (point0, modelViewProjectionMatrix, viewport, projectedPoint0);
            ViewVolume .projectPointMatrix (point1, modelViewProjectionMatrix, viewport, projectedPoint1);

            lineStipples [l]     = projectedPoint1 .x;
            lineStipples [l + 1] = projectedPoint1 .y;

            lineStipples [l + 3] = projectedPoint0 .x;
            lineStipples [l + 4] = projectedPoint0 .y;
            lineStipples [l + 5] = lengthSoFar;

            lengthSoFar += projectedPoint1 .subtract (projectedPoint0) .norm ();
         }

         gl .bindBuffer (gl .ARRAY_BUFFER, this .lineStippleBuffer);
         gl .bufferData (gl .ARRAY_BUFFER, lineStipples, gl .DYNAMIC_DRAW);
      };
   })(),
   displaySimple (gl, renderContext, shaderNode)
   {
      // Check if pass 1 and/or pass 2 are already run.

      const numLines = this .getVertices () .length / 8;

      if (this [_numLines1] !== numLines)
         return;

      if (this .hasNormals && this [_numLines3] !== numLines)
         return;

      // Setup vertex attributes.

      if (this .vertexArrayObject .enable (shaderNode .getProgram ()))
      {
         if (this .hasNormals)
            shaderNode .enableNormalAttribute (gl, this [_lineTrianglesBuffer3], DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_OFFSET);

         shaderNode .enableCoordIndexAttribute  (gl, this [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_COORD_INDEX_1_OFFSET);
         shaderNode .enableLengthSoFarAttribute (gl, this [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_LENGTH_SO_FAR_OFFSET);
         shaderNode .enableVertexAttribute      (gl, this [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_VERTEX_OFFSET);

         shaderNode .enableUintAttrib  (gl, "x3d_OtherCoordIndex", this [_lineTrianglesBuffer1], 1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_2_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_OtherVertex",     this [_lineTrianglesBuffer1], 4, DISPLAY_STRIDE, DISPLAY_OTHER_VERTEX_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_NormalSign",      this [_lineTrianglesBuffer1], 1, DISPLAY_STRIDE, DISPLAY_SIGN_OFFSET);
      }

      gl .drawArrays (gl .TRIANGLES, 0, this .vertexCount * 3);
   },
   displaySimpleInstanced (gl, shaderNode, shapeNode)
   {
      // Check if pass 1 and/or pass 2 are already run.

      const numLines = this .getVertices () .length / 8 * shapeNode .getNumInstances ();

      if (shapeNode [_numLines1] !== numLines)
         return;

      if (this .hasNormals && shapeNode [_numLines3] !== numLines)
         return;

      // Setup vertex attributes.

      const instances = shapeNode .getInstances ();

      if (instances .vertexArrayObject .update (this .updateInstances) .enable (shaderNode .getProgram ()))
      {
         shaderNode .enableInstanceMatrixAttribute (gl, shapeNode [_lineTrianglesBuffer2], 0, 0, 0);

         if (this .hasNormals)
         {
            if (shapeNode .normalMatrixOffset)
               shaderNode .enableInstanceNormalMatrixAttribute (gl, shapeNode [_lineTrianglesBuffer3], DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_MATRIX_OFFSET, 0);

            shaderNode .enableNormalAttribute (gl, shapeNode [_lineTrianglesBuffer3], DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_OFFSET);
         }

         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         shaderNode .enableCoordIndexAttribute  (gl, shapeNode [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_COORD_INDEX_1_OFFSET);
         shaderNode .enableLengthSoFarAttribute (gl, shapeNode [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_LENGTH_SO_FAR_OFFSET);
         shaderNode .enableVertexAttribute      (gl, shapeNode [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_VERTEX_OFFSET);

         shaderNode .enableUintAttrib  (gl, "x3d_OtherCoordIndex", shapeNode [_lineTrianglesBuffer1], 1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_2_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_OtherVertex",     shapeNode [_lineTrianglesBuffer1], 4, DISPLAY_STRIDE, DISPLAY_OTHER_VERTEX_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_NormalSign",      shapeNode [_lineTrianglesBuffer1], 1, DISPLAY_STRIDE, DISPLAY_SIGN_OFFSET);

         this .updateInstances = false;
      }

      gl .drawArrays (gl .TRIANGLES, 0, this .vertexCount * 3 * shapeNode .getNumInstances ());
   },
   display (gl, renderContext)
   {
      const
         { viewport, appearanceNode } = renderContext,
         linePropertiesNode = appearanceNode .getStyleProperties (1);

      if (linePropertiesNode .getApplied () && linePropertiesNode .getLinetype () !== 1)
         this .updateLengthSoFar (gl, renderContext);

      const
         browser              = this .getBrowser (),
         shaderNode           = appearanceNode .getShader (this, renderContext),
         renderModeNodes      = appearanceNode .getRenderModes (),
         primitiveMode        = browser .getPrimitiveMode (gl .TRIANGLES),
         transformShaderNode1 = browser .getLineTransformShader ();

      // Pass 1

      transformShaderNode1 .enable (gl);

      // Setup vertex attributes.

      if (this .vertexArrayObject .enable (transformShaderNode1 .getProgram ()))
      {
         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         if (this .coordIndices .length)
         {
            transformShaderNode1 .enableUintAttrib (gl, "x3d_CoordIndex0", this .coordIndexBuffer, 1, PASS1_COORD_INDEX_STRIDE, PASS1_COORD_INDEX_1_OFFSET);
            transformShaderNode1 .enableUintAttrib (gl, "x3d_CoordIndex1", this .coordIndexBuffer, 1, PASS1_COORD_INDEX_STRIDE, PASS1_COORD_INDEX_2_OFFSET);
         }

         transformShaderNode1 .enableFloatAttrib (gl, "x3d_LengthSoFar", this .lineStippleBuffer, 1, PASS1_LENGTH_SO_FAR_STRIDE, PASS1_LENGTH_SO_FAR_OFFSET);

         if (this .hasFogCoords)
         {
            transformShaderNode1 .enableFloatAttrib (gl, "x3d_FogDepth0", this .fogDepthBuffer, 1, PASS1_FOG_DEPTH_STRIDE, PASS1_FOG_DEPTH_1_OFFSET);
            transformShaderNode1 .enableFloatAttrib (gl, "x3d_FogDepth1", this .fogDepthBuffer, 1, PASS1_FOG_DEPTH_STRIDE, PASS1_FOG_DEPTH_2_OFFSET);
         }

         if (this .colorMaterial)
         {
            transformShaderNode1 .enableFloatAttrib (gl, "x3d_Color0", this .colorBuffer, 4, PASS1_COLOR_STRIDE, PASS1_COLOR_1_OFFSET);
            transformShaderNode1 .enableFloatAttrib (gl, "x3d_Color1", this .colorBuffer, 4, PASS1_COLOR_STRIDE, PASS1_COLOR_2_OFFSET);
         }

         transformShaderNode1 .enableFloatAttrib (gl, "x3d_Vertex0", this .vertexBuffer, 4, PASS1_VERTEX_STRIDE, PASS1_VERTEX_1_OFFSET);
         transformShaderNode1 .enableFloatAttrib (gl, "x3d_Vertex1", this .vertexBuffer, 4, PASS1_VERTEX_STRIDE, PASS1_VERTEX_2_OFFSET);
      }

      const numLines = this .getVertices () .length / 8;

      // Create lineTrianglesBuffer1

      if (this [_numLines1] !== numLines)
      {
         this [_numLines1]              = numLines;
         this [_lineTrianglesBuffer1] ??= gl .createBuffer ();

         gl .bindBuffer (gl .ARRAY_BUFFER, this [_lineTrianglesBuffer1]);
         gl .bufferData (gl .ARRAY_BUFFER, new Float32Array ((PASS1_NUM_FLOATS * 6) * numLines), gl .DYNAMIC_DRAW);
      }

      // Transform lines.

      gl .bindBuffer (gl .ARRAY_BUFFER, null);
      gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, browser .getLineTransformFeedback ());
      gl .bindBufferBase (gl .TRANSFORM_FEEDBACK_BUFFER, 0, this [_lineTrianglesBuffer1]);
      gl .enable (gl .RASTERIZER_DISCARD);
      gl .beginTransformFeedback (gl .POINTS);
      gl .drawArraysInstanced (gl .POINTS, 0, this .vertexCount / 2, 2);
      gl .endTransformFeedback ();
      gl .disable (gl .RASTERIZER_DISCARD);
      gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, null);

      // DEBUG

      // const data = new Float32Array (18 * 6 * this .vertexCount / 2);
      // gl .bindBuffer (gl .ARRAY_BUFFER, this [_lineTrianglesBuffer1]);
      // gl .getBufferSubData (gl .ARRAY_BUFFER, 0, data);
      // console .log (data);

      // Pass 3

      if (this .hasNormals)
      {
         const transformShaderNode3 = browser .getLineTransformInstancedShader (3);

         transformShaderNode3 .enable (gl);

         // Setup vertex attributes.
         if (this .vertexArrayObject .enable (transformShaderNode3 .getProgram ()))
         {
            if (this .hasTangents)
               transformShaderNode3 .enableTangentAttribute (gl, this .tangentBuffer, 0, 0);

            if (this .hasTangents)
            {
               transformShaderNode3 .enableFloatAttrib (gl, "x3d_Tangent0", this .tangentBuffer, 4, PASS2_TANGENT_STRIDE, PASS2_TANGENT_1_OFFSET);
               transformShaderNode3 .enableFloatAttrib (gl, "x3d_Tangent1", this .tangentBuffer, 4, PASS2_TANGENT_STRIDE, PASS2_TANGENT_2_OFFSET);
            }

            transformShaderNode3 .enableFloatAttrib (gl, "x3d_Normal0", this .normalBuffer, 3, PASS2_NORMAL_STRIDE, PASS2_NORMAL_1_OFFSET);
            transformShaderNode3 .enableFloatAttrib (gl, "x3d_Normal1", this .normalBuffer, 3, PASS2_NORMAL_STRIDE, PASS2_NORMAL_2_OFFSET);
         }

         // Create lineTrianglesBuffer3

         if (this [_numLines3] !== numLines)
         {
            this [_numLines3]              = numLines;
            this [_lineTrianglesBuffer3] ??= gl .createBuffer ();

            gl .bindBuffer (gl .ARRAY_BUFFER, this [_lineTrianglesBuffer3]);
            gl .bufferData (gl .ARRAY_BUFFER, new Float32Array ((PASS3_NUM_FLOATS * 6) * numLines), gl .DYNAMIC_DRAW);
         }

         // Transform lines.

         gl .bindBuffer (gl .ARRAY_BUFFER, null);
         gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, browser .getLineTransformFeedback ());
         gl .bindBufferBase (gl .TRANSFORM_FEEDBACK_BUFFER, 0, this [_lineTrianglesBuffer3]);
         gl .enable (gl .RASTERIZER_DISCARD);
         gl .beginTransformFeedback (gl .POINTS);
         gl .drawArraysInstanced (gl .POINTS, 0, this .vertexCount / 2, 2);
         gl .endTransformFeedback ();
         gl .disable (gl .RASTERIZER_DISCARD);
         gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, null);

         // DEBUG

         // const data = new Float32Array (9 * 6 * 2);
         // gl .bindBuffer (gl .ARRAY_BUFFER, shapeNode [_lineTrianglesBuffer3]);
         // gl .getBufferSubData (gl .ARRAY_BUFFER, 0, data);
         // console .log (data);
      }

      // Set viewport.

      gl .viewport (... viewport);
      gl .scissor (... viewport);

      // Enable render mode nodes.

      for (const node of renderModeNodes)
         node .enable (gl);

      // Setup shader.

      shaderNode .enable (gl);
      shaderNode .setUniforms (gl, renderContext, this);

      // Setup vertex attributes.

      if (this .vertexArrayObject .enable (shaderNode .getProgram ()))
      {
         if (this .hasNormals)
         {
            if (this .hasTangents)
               shaderNode .enableTangentAttribute (gl, this [_lineTrianglesBuffer3], DISPLAY_NORMAL_STRIDE, DISPLAY_TANGENT_OFFSET);

            shaderNode .enableNormalAttribute (gl, this [_lineTrianglesBuffer3], DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_OFFSET);
         }

         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         shaderNode .enableCoordIndexAttribute  (gl, this [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_COORD_INDEX_1_OFFSET);
         shaderNode .enableLengthSoFarAttribute (gl, this [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_LENGTH_SO_FAR_OFFSET);

         if (this .hasFogCoords)
            shaderNode .enableFogDepthAttribute (gl, this [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_FOG_COORD_OFFSET);

         if (this .colorMaterial)
            shaderNode .enableColorAttribute (gl, this [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_COLOR_OFFSET);

         shaderNode .enableVertexAttribute (gl, this [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_VERTEX_OFFSET);

         shaderNode .enableUintAttrib  (gl, "x3d_OtherCoordIndex", this [_lineTrianglesBuffer1], 1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_2_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_OtherVertex",     this [_lineTrianglesBuffer1], 4, DISPLAY_STRIDE, DISPLAY_OTHER_VERTEX_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_NormalSign",      this [_lineTrianglesBuffer1], 1, DISPLAY_STRIDE, DISPLAY_SIGN_OFFSET);
      }

      gl .frontFace (gl .CCW);
      gl .enable (gl .CULL_FACE);
      gl .drawArrays (primitiveMode, 0, this .vertexCount * 3);

      // Disable render mode nodes.

      for (const node of renderModeNodes)
         node .disable (gl);

      // Reset texture units.

      browser .resetTextureUnits ();
   },
   displayInstanced (gl, renderContext, shapeNode)
   {
      const
         { viewport, appearanceNode } = renderContext,
         linePropertiesNode = appearanceNode .getStyleProperties (1);

      if (linePropertiesNode .getApplied () && linePropertiesNode .getLinetype () !== 1)
         this .updateLengthSoFar (gl, renderContext);

      const
         browser              = this .getBrowser (),
         geometryContext      = shapeNode .getGeometryContext (),
         shaderNode           = appearanceNode .getShader (geometryContext, renderContext),
         renderModeNodes      = appearanceNode .getRenderModes (),
         primitiveMode        = browser .getPrimitiveMode (gl .TRIANGLES),
         transformShaderNode1 = browser .getLineTransformInstancedShader (1);

      // Pass 1

      transformShaderNode1 .enable (gl);

      // Setup vertex attributes.

      const instances = shapeNode .getInstances ();

      if (instances .vertexArrayObject .update (this .updateInstances) .enable (transformShaderNode1 .getProgram ()))
      {
         const { instancesStride, matrixOffset, colorOffset } = shapeNode;

         transformShaderNode1 .enableInstanceMatrixAttribute (gl, instances, instancesStride, matrixOffset, 2);

         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         if (this .coordIndices .length)
         {
            transformShaderNode1 .enableUintAttrib (gl, "x3d_CoordIndex0", this .coordIndexBuffer, 1, PASS1_COORD_INDEX_STRIDE, PASS1_COORD_INDEX_1_OFFSET);
            transformShaderNode1 .enableUintAttrib (gl, "x3d_CoordIndex1", this .coordIndexBuffer, 1, PASS1_COORD_INDEX_STRIDE, PASS1_COORD_INDEX_2_OFFSET);
         }

         transformShaderNode1 .enableFloatAttrib (gl, "x3d_LengthSoFar", this .lineStippleBuffer, 1, PASS1_LENGTH_SO_FAR_STRIDE, PASS1_LENGTH_SO_FAR_OFFSET);

         if (this .hasFogCoords)
         {
            transformShaderNode1 .enableFloatAttrib (gl, "x3d_FogDepth0", this .fogDepthBuffer, 1, PASS1_FOG_DEPTH_STRIDE, PASS1_FOG_DEPTH_1_OFFSET);
            transformShaderNode1 .enableFloatAttrib (gl, "x3d_FogDepth1", this .fogDepthBuffer, 1, PASS1_FOG_DEPTH_STRIDE, PASS1_FOG_DEPTH_2_OFFSET);
         }

         if (geometryContext .colorMaterial)
         {
            if (geometryContext === this)
            {
               transformShaderNode1 .enableFloatAttrib (gl, "x3d_Color0", this .colorBuffer, 4, PASS1_COLOR_STRIDE, PASS1_COLOR_1_OFFSET);
               transformShaderNode1 .enableFloatAttrib (gl, "x3d_Color1", this .colorBuffer, 4, PASS1_COLOR_STRIDE, PASS1_COLOR_2_OFFSET);
            }
            else
            {
               transformShaderNode1 .enableFloatAttrib (gl, "x3d_Color0", instances, 4, instancesStride, colorOffset, 2);
               transformShaderNode1 .enableFloatAttrib (gl, "x3d_Color1", instances, 4, instancesStride, colorOffset, 2);
            }
         }

         transformShaderNode1 .enableFloatAttrib (gl, "x3d_Vertex0", this .vertexBuffer, 4, PASS1_VERTEX_STRIDE, PASS1_VERTEX_1_OFFSET);
         transformShaderNode1 .enableFloatAttrib (gl, "x3d_Vertex1", this .vertexBuffer, 4, PASS1_VERTEX_STRIDE, PASS1_VERTEX_2_OFFSET);
      }

      // Create lineTrianglesBuffer1

      const numLines = this .getVertices () .length / 8 * shapeNode .getNumInstances ();

      if (shapeNode [_numLines1] !== numLines)
      {
         shapeNode [_numLines1]              = numLines;
         shapeNode [_lineTrianglesBuffer1] ??= gl .createBuffer ();

         gl .bindBuffer (gl .ARRAY_BUFFER, shapeNode [_lineTrianglesBuffer1]);
         gl .bufferData (gl .ARRAY_BUFFER, new Float32Array ((PASS1_NUM_FLOATS * 6) * numLines), gl .DYNAMIC_DRAW);
      }

      // Transform lines.

      gl .bindBuffer (gl .ARRAY_BUFFER, null);
      gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, browser .getLineTransformFeedback ());
      gl .bindBufferBase (gl .TRANSFORM_FEEDBACK_BUFFER, 0, shapeNode [_lineTrianglesBuffer1]);
      gl .enable (gl .RASTERIZER_DISCARD);
      gl .beginTransformFeedback (gl .POINTS);
      gl .drawArraysInstanced (gl .POINTS, 0, this .vertexCount / 2, 2 * shapeNode .getNumInstances ());
      gl .endTransformFeedback ();
      gl .disable (gl .RASTERIZER_DISCARD);
      gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, null);

      // DEBUG

      // const data = new Float32Array (PASS1_NUM_FLOATS * 6 * this .vertexCount / 2);
      // gl .bindBuffer (gl .ARRAY_BUFFER, shapeNode [_lineTrianglesBuffer1]);
      // gl .getBufferSubData (gl .ARRAY_BUFFER, 0, data);
      // console .log (data);

      // Pass 2

      const transformShaderNode2 = browser .getLineTransformInstancedShader (2);

      transformShaderNode2 .enable (gl);

      // Setup vertex attributes.

      if (instances .vertexArrayObject .update (this .updateInstances) .enable (transformShaderNode2 .getProgram ()))
      {
         const { instancesStride, matrixOffset } = shapeNode;

         transformShaderNode2 .enableInstanceMatrixAttribute (gl, instances, instancesStride, matrixOffset, 1);
      }

      // Create lineTrianglesBuffer2

      if (shapeNode [_numLines2] !== numLines)
      {
         shapeNode [_numLines2]              = numLines;
         shapeNode [_lineTrianglesBuffer2] ??= gl .createBuffer ();

         gl .bindBuffer (gl .ARRAY_BUFFER, shapeNode [_lineTrianglesBuffer2]);
         gl .bufferData (gl .ARRAY_BUFFER, new Float32Array ((PASS2_NUM_FLOATS * 6) * numLines), gl .DYNAMIC_DRAW);
      }

      // Transform lines.

      gl .bindBuffer (gl .ARRAY_BUFFER, null);
      gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, browser .getLineTransformFeedback ());
      gl .bindBufferBase (gl .TRANSFORM_FEEDBACK_BUFFER, 0, shapeNode [_lineTrianglesBuffer2]);
      gl .enable (gl .RASTERIZER_DISCARD);
      gl .beginTransformFeedback (gl .POINTS);
      gl .drawArraysInstanced (gl .POINTS, 0, this .vertexCount, shapeNode .getNumInstances ());
      gl .endTransformFeedback ();
      gl .disable (gl .RASTERIZER_DISCARD);
      gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, null);

      // DEBUG

      // const data = new Float32Array (PASS2_NUM_FLOATS * 6 * 2);
      // gl .bindBuffer (gl .ARRAY_BUFFER, shapeNode [_lineTrianglesBuffer2]);
      // gl .getBufferSubData (gl .ARRAY_BUFFER, 0, data);
      // console .log (data);

      // Pass 3

      if (this .hasNormals)
      {
         const transformShaderNode3 = browser .getLineTransformInstancedShader (3);

         transformShaderNode3 .enable (gl);

         // Setup vertex attributes.

         if (instances .vertexArrayObject .update (this .updateInstances) .enable (transformShaderNode3 .getProgram ()))
         {
            const { instancesStride, normalMatrixOffset } = shapeNode;

            transformShaderNode3 .enableInstanceNormalMatrixAttribute (gl, instances, instancesStride, normalMatrixOffset, 2);

            if (this .hasTangents)
               transformShaderNode3 .enableTangentAttribute (gl, this .tangentBuffer, 0, 0);

            if (this .hasTangents)
            {
               transformShaderNode3 .enableFloatAttrib (gl, "x3d_Tangent0", this .tangentBuffer, 4, PASS2_TANGENT_STRIDE, PASS2_TANGENT_1_OFFSET);
               transformShaderNode3 .enableFloatAttrib (gl, "x3d_Tangent1", this .tangentBuffer, 4, PASS2_TANGENT_STRIDE, PASS2_TANGENT_2_OFFSET);
            }

            transformShaderNode3 .enableFloatAttrib (gl, "x3d_Normal0", this .normalBuffer, 3, PASS2_NORMAL_STRIDE, PASS2_NORMAL_1_OFFSET);
            transformShaderNode3 .enableFloatAttrib (gl, "x3d_Normal1", this .normalBuffer, 3, PASS2_NORMAL_STRIDE, PASS2_NORMAL_2_OFFSET);
         }

         // Create lineTrianglesBuffer3

         if (shapeNode [_numLines3] !== numLines)
         {
            shapeNode [_numLines3]              = numLines;
            shapeNode [_lineTrianglesBuffer3] ??= gl .createBuffer ();

            gl .bindBuffer (gl .ARRAY_BUFFER, shapeNode [_lineTrianglesBuffer3]);
            gl .bufferData (gl .ARRAY_BUFFER, new Float32Array ((PASS3_NUM_FLOATS * 6) * numLines), gl .DYNAMIC_DRAW);
         }

         // Transform lines.

         gl .bindBuffer (gl .ARRAY_BUFFER, null);
         gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, browser .getLineTransformFeedback ());
         gl .bindBufferBase (gl .TRANSFORM_FEEDBACK_BUFFER, 0, shapeNode [_lineTrianglesBuffer3]);
         gl .enable (gl .RASTERIZER_DISCARD);
         gl .beginTransformFeedback (gl .POINTS);
         gl .drawArraysInstanced (gl .POINTS, 0, this .vertexCount / 2, 2 * shapeNode .getNumInstances ());
         gl .endTransformFeedback ();
         gl .disable (gl .RASTERIZER_DISCARD);
         gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, null);

         // DEBUG

         // const data = new Float32Array (9 * 6 * 2);
         // gl .bindBuffer (gl .ARRAY_BUFFER, shapeNode [_lineTrianglesBuffer3]);
         // gl .getBufferSubData (gl .ARRAY_BUFFER, 0, data);
         // console .log (data);
      }

      // Set viewport.

      gl .viewport (... viewport);
      gl .scissor (... viewport);

      // Enable render mode nodes.

      for (const node of renderModeNodes)
         node .enable (gl);

      // Setup shader.

      shaderNode .enable (gl);
      shaderNode .setUniforms (gl, renderContext, geometryContext);

      // Setup vertex attributes.

      if (instances .vertexArrayObject .update (this .updateInstances) .enable (shaderNode .getProgram ()))
      {
         shaderNode .enableInstanceMatrixAttribute (gl, shapeNode [_lineTrianglesBuffer2], 0, 0, 0);

         if (this .hasNormals)
         {
            if (shapeNode .normalMatrixOffset)
               shaderNode .enableInstanceNormalMatrixAttribute (gl, shapeNode [_lineTrianglesBuffer3], DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_MATRIX_OFFSET, 0);

            if (this .hasTangents)
               shaderNode .enableTangentAttribute (gl, shapeNode [_lineTrianglesBuffer3], DISPLAY_NORMAL_STRIDE, DISPLAY_TANGENT_OFFSET);

            shaderNode .enableNormalAttribute (gl, shapeNode [_lineTrianglesBuffer3], DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_OFFSET);
         }

         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         shaderNode .enableCoordIndexAttribute  (gl, shapeNode [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_COORD_INDEX_1_OFFSET);
         shaderNode .enableLengthSoFarAttribute (gl, shapeNode [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_LENGTH_SO_FAR_OFFSET);

         if (this .hasFogCoords)
            shaderNode .enableFogDepthAttribute (gl, shapeNode [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_FOG_COORD_OFFSET);

         if (geometryContext .colorMaterial)
            shaderNode .enableColorAttribute (gl, shapeNode [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_COLOR_OFFSET);

         shaderNode .enableVertexAttribute (gl, shapeNode [_lineTrianglesBuffer1], DISPLAY_STRIDE, DISPLAY_VERTEX_OFFSET);

         shaderNode .enableUintAttrib  (gl, "x3d_OtherCoordIndex", shapeNode [_lineTrianglesBuffer1], 1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_2_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_OtherVertex",     shapeNode [_lineTrianglesBuffer1], 4, DISPLAY_STRIDE, DISPLAY_OTHER_VERTEX_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_NormalSign",      shapeNode [_lineTrianglesBuffer1], 1, DISPLAY_STRIDE, DISPLAY_SIGN_OFFSET);

         this .updateInstances = false;
      }

      gl .frontFace (gl .CCW);
      gl .enable (gl .CULL_FACE);
      gl .drawArrays (primitiveMode, 0, this .vertexCount * 3 * shapeNode .getNumInstances ());

      // Disable render mode nodes.

      for (const node of renderModeNodes)
         node .disable (gl);

      // Reset texture units.

      browser .resetTextureUnits ();
   },
});

Object .defineProperties (X3DLineGeometryNode, X3DNode .getStaticProperties ("X3DLineGeometryNode", "Rendering", 1));

export default X3DLineGeometryNode;
