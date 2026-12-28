import X3DNode         from "../Core/X3DNode.js";
import X3DGeometryNode from "./X3DGeometryNode.js";
import ViewVolume      from "../../../standard/Math/Geometry/ViewVolume.js";
import Vector2         from "../../../standard/Math/Numbers/Vector2.js";
import Vector4         from "../../../standard/Math/Numbers/Vector4.js";
import Matrix4         from "../../../standard/Math/Numbers/Matrix4.js";

const
   PASS1_COORD_INDEX_1_OFFSET = 0,
   PASS1_COORD_INDEX_2_OFFSET = 1 * Uint32Array .BYTES_PER_ELEMENT,
   PASS1_COORD_INDEX_STRIDE   = 2 * Uint32Array .BYTES_PER_ELEMENT,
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
   PASS2_NUM_FLOATS = 7;

const
   DISPLAY_LINE_ID_OFFSET       = 0,
   DISPLAY_COORD_INDEX_1_OFFSET = 1 * Uint32Array .BYTES_PER_ELEMENT,
   DISPLAY_COORD_INDEX_2_OFFSET = 2 * Uint32Array .BYTES_PER_ELEMENT,
   DISPLAY_FOG_COORD_OFFSET     = 3 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_COLOR_OFFSET         = 4 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_VERTEX_OFFSET        = 8 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_OTHER_VERTEX_OFFSET  = 12 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_SIGN_OFFSET          = 16 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_STRIDE               = PASS1_NUM_FLOATS * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_TANGENT_OFFSET       = 0,
   DISPLAY_NORMAL_OFFSET        = 4 * Float32Array .BYTES_PER_ELEMENT,
   DISPLAY_NORMAL_STRIDE        = PASS2_NUM_FLOATS * Float32Array .BYTES_PER_ELEMENT;

function X3DLineGeometryNode (executionContext)
{
   if (!this .getExecutionContext ())
      X3DGeometryNode .call (this, executionContext);

   // Private properties

   const
      browser = this .getBrowser (),
      gl      = browser .getContext ();

   this .lengthSoFarArray   = new Float32Array ();
   this .lengthSoFarTexture = gl .createTexture ();

   gl .bindTexture (gl .TEXTURE_2D, this .lengthSoFarTexture);

   gl .texParameteri (gl .TEXTURE_2D, gl .TEXTURE_WRAP_S,     gl .CLAMP_TO_EDGE);
   gl .texParameteri (gl .TEXTURE_2D, gl .TEXTURE_WRAP_T,     gl .CLAMP_TO_EDGE);
   gl .texParameteri (gl .TEXTURE_2D, gl .TEXTURE_MAG_FILTER, gl .NEAREST);
   gl .texParameteri (gl .TEXTURE_2D, gl .TEXTURE_MIN_FILTER, gl .NEAREST);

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
   { },
   transfer ()
   {
      X3DGeometryNode .prototype .transfer .call (this);

      this .mustBuildLines = true;
   },
   buildLines ()
   {
      if (!this .mustBuildLines)
         return;

      this .mustBuildLines = false;

      const
         browser = this .getBrowser (),
         gl      = browser .getContext ();

      // Line stipple support.

      const
         numLines        = this .getVertices () .length / 8,
         numLengthSoFar2 = Math .ceil (Math .sqrt (numLines)) || 1,
         numLengthSoFar  = numLengthSoFar2 * numLengthSoFar2;

      if (this .lengthSoFarArray .length !== numLengthSoFar)
         this .lengthSoFarArray = new Float32Array (numLengthSoFar);

      // Pass 1

      const transformShaderNode1 = browser .getLineTransformShader (1);

      transformShaderNode1 .enable (gl);

      // Setup vertex attributes.

      if (this .vertexArrayObject .enable (transformShaderNode1 .getProgram ()))
      {
         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         if (this .coordIndices .length)
         {
            transformShaderNode1 .enableIntAttrib (gl, "x3d_CoordIndex0", this .coordIndexBuffer, 1, PASS1_COORD_INDEX_STRIDE, PASS1_COORD_INDEX_1_OFFSET);
            transformShaderNode1 .enableIntAttrib (gl, "x3d_CoordIndex1", this .coordIndexBuffer, 1, PASS1_COORD_INDEX_STRIDE, PASS1_COORD_INDEX_2_OFFSET);
         }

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

      // Create lineTrianglesBuffer1

      if (this .numLines1 !== numLines)
      {
         this .numLines1              = numLines;
         this .lineTrianglesBuffer1 ??= gl .createBuffer ();

         gl .bindBuffer (gl .ARRAY_BUFFER, this .lineTrianglesBuffer1);
         gl .bufferData (gl .ARRAY_BUFFER, new Float32Array (PASS1_NUM_FLOATS * 6 * numLines), gl .DYNAMIC_DRAW);
      }

      // Transform lines.

      gl .bindBuffer (gl .ARRAY_BUFFER, null);
      gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, browser .getLineTransformFeedback ());
      gl .bindBufferBase (gl .TRANSFORM_FEEDBACK_BUFFER, 0, this .lineTrianglesBuffer1);
      gl .enable (gl .RASTERIZER_DISCARD);
      gl .beginTransformFeedback (gl .POINTS);
      gl .drawArraysInstanced (gl .POINTS, 0, this .vertexCount / 2, 2);
      gl .endTransformFeedback ();
      gl .disable (gl .RASTERIZER_DISCARD);
      gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, null);

      // DEBUG

      // const data = new Float32Array (PASS1_NUM_FLOATS * 6 * this .vertexCount / 2);
      // gl .bindBuffer (gl .ARRAY_BUFFER, this .lineTrianglesBuffer1);
      // gl .getBufferSubData (gl .ARRAY_BUFFER, 0, data);
      // console .log (data);

      // Pass 2

      if (this .hasNormals)
      {
         const transformShaderNode2 = browser .getLineTransformShader (2);

         transformShaderNode2 .enable (gl);

         // Setup vertex attributes.

         if (this .vertexArrayObject .enable (transformShaderNode2 .getProgram ()))
         {
            if (this .hasTangents)
            {
               transformShaderNode2 .enableFloatAttrib (gl, "x3d_Tangent0", this .tangentBuffer, 4, PASS2_TANGENT_STRIDE, PASS2_TANGENT_1_OFFSET);
               transformShaderNode2 .enableFloatAttrib (gl, "x3d_Tangent1", this .tangentBuffer, 4, PASS2_TANGENT_STRIDE, PASS2_TANGENT_2_OFFSET);
            }

            transformShaderNode2 .enableFloatAttrib (gl, "x3d_Normal0", this .normalBuffer, 3, PASS2_NORMAL_STRIDE, PASS2_NORMAL_1_OFFSET);
            transformShaderNode2 .enableFloatAttrib (gl, "x3d_Normal1", this .normalBuffer, 3, PASS2_NORMAL_STRIDE, PASS2_NORMAL_2_OFFSET);
         }

         // Create lineTrianglesBuffer3

         if (this .numLines2 !== numLines)
         {
            this .numLines2              = numLines;
            this .lineTrianglesBuffer2 ??= gl .createBuffer ();

            gl .bindBuffer (gl .ARRAY_BUFFER, this .lineTrianglesBuffer2);
            gl .bufferData (gl .ARRAY_BUFFER, new Float32Array (PASS2_NUM_FLOATS * 6 * numLines), gl .DYNAMIC_DRAW);
         }

         // Transform lines.

         gl .bindBuffer (gl .ARRAY_BUFFER, null);
         gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, browser .getLineTransformFeedback ());
         gl .bindBufferBase (gl .TRANSFORM_FEEDBACK_BUFFER, 0, this .lineTrianglesBuffer2);
         gl .enable (gl .RASTERIZER_DISCARD);
         gl .beginTransformFeedback (gl .POINTS);
         gl .drawArraysInstanced (gl .POINTS, 0, this .vertexCount / 2, 2);
         gl .endTransformFeedback ();
         gl .disable (gl .RASTERIZER_DISCARD);
         gl .bindTransformFeedback (gl .TRANSFORM_FEEDBACK, null);

         // DEBUG

         // const data = new Float32Array (PASS2_NUM_FLOATS * 6 * this .vertexCount / 2);
         // gl .bindBuffer (gl .ARRAY_BUFFER, this .lineTrianglesBuffer2);
         // gl .getBufferSubData (gl .ARRAY_BUFFER, 0, data);
         // console .log (data);
      }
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
            lengthSoFarArray = this .lengthSoFarArray,
            vertices         = this .getVertices (),
            numVertices      = vertices .length,
            numLines         = numVertices / 8,
            size             = Math .ceil (Math .sqrt (numLines)) || 1;

         modelViewProjectionMatrix .assign (modelViewMatrix) .multRight (projectionMatrix);

         let lengthSoFar = 0;

         for (let i = 0, l = 0; i < numVertices; i += 8, ++ l)
         {
            lengthSoFarArray [l] = lengthSoFar;

            point0 .set (vertices [i],     vertices [i + 1], vertices [i + 2], vertices [i + 3]);
            point1 .set (vertices [i + 4], vertices [i + 5], vertices [i + 6], vertices [i + 7]);

            ViewVolume .projectPointMatrix (point0, modelViewProjectionMatrix, viewport, projectedPoint0);
            ViewVolume .projectPointMatrix (point1, modelViewProjectionMatrix, viewport, projectedPoint1);

            lengthSoFar += projectedPoint1 .subtract (projectedPoint0) .norm ();
         }

         gl .bindTexture (gl .TEXTURE_2D, this .lengthSoFarTexture);
         gl .texImage2D (gl .TEXTURE_2D, 0, gl .R32F, size, size, 0, gl .RED, gl .FLOAT, lengthSoFarArray);
      };
   })(),
   displaySimple (gl, renderContext, shaderNode)
   {
      // Check if pass 1 and/or pass 2 are already run.

      const numLines = this .getVertices () .length / 8;

      if (this .numLines1 !== numLines)
         return;

      if (this .hasNormals && this .numLines2 !== numLines)
         return;

      if (shaderNode .x3d_LengthSoFar)
      {
         const textureUnit = this .getBrowser () .popTextureUnit ();

         gl .activeTexture (gl .TEXTURE0 + textureUnit);
         gl .bindTexture (gl .TEXTURE_2D, this .lengthSoFarTexture);
         gl .uniform1i (shaderNode .x3d_LengthSoFar, textureUnit);
      }

      // Setup vertex attributes.

      if (this .vertexArrayObject .enable (shaderNode .getProgram ()))
      {
         shaderNode .enableCoordIndexAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_1_OFFSET);

         if (this .hasNormals)
            shaderNode .enableNormalAttribute (gl, this .lineTrianglesBuffer2, DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_OFFSET);

         shaderNode .enableVertexAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_VERTEX_OFFSET);

         shaderNode .enableIntAttrib   (gl, "x3d_LineID",          this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_LINE_ID_OFFSET);
         shaderNode .enableIntAttrib   (gl, "x3d_OtherCoordIndex", this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_2_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_OtherVertex",     this .lineTrianglesBuffer1, 4, DISPLAY_STRIDE, DISPLAY_OTHER_VERTEX_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_NormalSign",      this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_SIGN_OFFSET);
      }

      gl .drawArrays (gl .TRIANGLES, 0, this .vertexCount * 3);
   },
   displaySimpleInstanced (gl, shaderNode, shapeNode)
   {
      // Check if pass 1 and/or pass 2 are already run.

      const numLines = this .getVertices () .length / 8;

      if (this .numLines1 !== numLines)
         return;

      if (this .hasNormals && this .numLines2 !== numLines)
         return;

      if (shaderNode .x3d_LengthSoFar)
      {
         const textureUnit = this .getBrowser () .popTextureUnit ();

         gl .activeTexture (gl .TEXTURE0 + textureUnit);
         gl .bindTexture (gl .TEXTURE_2D, this .lengthSoFarTexture);
         gl .uniform1i (shaderNode .x3d_LengthSoFar, textureUnit);
      }

      // Setup vertex attributes.

      const instances = shapeNode .getInstances ();

      if (instances .vertexArrayObject .update (this .updateInstances) .enable (shaderNode .getProgram ()))
      {
         const { instancesStride, particleOffset, matrixOffset, normalMatrixOffset } = shapeNode;

         if (particleOffset !== undefined)
            shaderNode .enableParticleAttribute (gl, instances, instancesStride, particleOffset, 1);

         shaderNode .enableInstanceMatrixAttribute (gl, instances, instancesStride, matrixOffset, 1);

         if (normalMatrixOffset !== undefined)
            shaderNode .enableInstanceNormalMatrixAttribute (gl, instances, instancesStride, normalMatrixOffset, 1);

         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         shaderNode .enableCoordIndexAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_1_OFFSET);

         if (this .hasNormals)
            shaderNode .enableNormalAttribute (gl, this .lineTrianglesBuffer2, DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_OFFSET);

         shaderNode .enableVertexAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_VERTEX_OFFSET);

         shaderNode .enableIntAttrib   (gl, "x3d_LineID",          this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_LINE_ID_OFFSET);
         shaderNode .enableIntAttrib   (gl, "x3d_OtherCoordIndex", this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_2_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_OtherVertex",     this .lineTrianglesBuffer1, 4, DISPLAY_STRIDE, DISPLAY_OTHER_VERTEX_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_NormalSign",      this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_SIGN_OFFSET);

         this .updateInstances = false;
      }

      gl .drawArraysInstanced (gl .TRIANGLES, 0, this .vertexCount * 3, shapeNode .getNumInstances ());
   },
   display (gl, renderContext)
   {
      const
         { viewport, appearanceNode } = renderContext,
         browser            = this .getBrowser (),
         shaderNode         = appearanceNode .getShader (this, renderContext),
         renderModeNodes    = appearanceNode .getRenderModes (),
         primitiveMode      = browser .getPrimitiveMode (gl .TRIANGLES),
         linePropertiesNode = appearanceNode .getStyleProperties (1);

      this .buildLines ();

      if (linePropertiesNode .getApplied () && linePropertiesNode .getLinetype () !== 1)
         this .updateLengthSoFar (gl, renderContext);

      // Set viewport.

      gl .viewport (... viewport);
      gl .scissor (... viewport);

      // Enable render mode nodes.

      for (const node of renderModeNodes)
         node .enable (gl);

      // Setup shader.

      shaderNode .enable (gl);
      shaderNode .setUniforms (gl, renderContext, this);

      if (shaderNode .x3d_LengthSoFar)
      {
         const textureUnit = this .getBrowser () .popTextureUnit ();

         gl .activeTexture (gl .TEXTURE0 + textureUnit);
         gl .bindTexture (gl .TEXTURE_2D, this .lengthSoFarTexture);
         gl .uniform1i (shaderNode .x3d_LengthSoFar, textureUnit);
      }

      // Setup vertex attributes.

      if (this .vertexArrayObject .enable (shaderNode .getProgram ()))
      {
         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         shaderNode .enableCoordIndexAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_1_OFFSET);

         if (this .hasFogCoords)
            shaderNode .enableFogDepthAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_FOG_COORD_OFFSET);

         if (this .colorMaterial)
            shaderNode .enableColorAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_COLOR_OFFSET);

         if (this .hasNormals)
         {
            if (this .hasTangents)
               shaderNode .enableTangentAttribute (gl, this .lineTrianglesBuffer2, DISPLAY_NORMAL_STRIDE, DISPLAY_TANGENT_OFFSET);

            shaderNode .enableNormalAttribute (gl, this .lineTrianglesBuffer2, DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_OFFSET);
         }

         shaderNode .enableVertexAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_VERTEX_OFFSET);

         shaderNode .enableIntAttrib   (gl, "x3d_LineID",          this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_LINE_ID_OFFSET);
         shaderNode .enableIntAttrib   (gl, "x3d_OtherCoordIndex", this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_2_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_OtherVertex",     this .lineTrianglesBuffer1, 4, DISPLAY_STRIDE, DISPLAY_OTHER_VERTEX_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_NormalSign",      this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_SIGN_OFFSET);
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
         browser            = this .getBrowser (),
         geometryContext    = shapeNode .getGeometryContext (),
         shaderNode         = appearanceNode .getShader (geometryContext, renderContext),
         renderModeNodes    = appearanceNode .getRenderModes (),
         primitiveMode      = browser .getPrimitiveMode (gl .TRIANGLES),
         linePropertiesNode = appearanceNode .getStyleProperties (1);

      this .buildLines ();

      if (linePropertiesNode .getApplied () && linePropertiesNode .getLinetype () !== 1)
         this .updateLengthSoFar (gl, renderContext);

      // Set viewport.

      gl .viewport (... viewport);
      gl .scissor (... viewport);

      // Enable render mode nodes.

      for (const node of renderModeNodes)
         node .enable (gl);

      // Setup shader.

      shaderNode .enable (gl);
      shaderNode .setUniforms (gl, renderContext, geometryContext);

      if (shaderNode .x3d_LengthSoFar)
      {
         const textureUnit = this .getBrowser () .popTextureUnit ();

         gl .activeTexture (gl .TEXTURE0 + textureUnit);
         gl .bindTexture (gl .TEXTURE_2D, this .lengthSoFarTexture);
         gl .uniform1i (shaderNode .x3d_LengthSoFar, textureUnit);
      }

      // Setup vertex attributes.

      const instances = shapeNode .getInstances ();

      if (instances .vertexArrayObject .update (this .updateInstances) .enable (shaderNode .getProgram ()))
      {
         const { instancesStride, particleOffset, velocityOffset, matrixOffset, normalMatrixOffset, colorOffset } = shapeNode;

         if (particleOffset !== undefined)
            shaderNode .enableParticleAttribute (gl, instances, instancesStride, particleOffset, 1);

         if (velocityOffset !== undefined)
            shaderNode .enableParticleVelocityAttribute (gl, instances, instancesStride, velocityOffset, 1);

         shaderNode .enableInstanceMatrixAttribute (gl, instances, instancesStride, matrixOffset, 1);

         if (normalMatrixOffset !== undefined)
            shaderNode .enableInstanceNormalMatrixAttribute (gl, instances, instancesStride, normalMatrixOffset, 1);

         // for (let i = 0, length = attribNodes .length; i < length; ++ i)
         //    attribNodes [i] .enable (gl, shaderNode, attribBuffers [i]);

         shaderNode .enableCoordIndexAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_1_OFFSET);

         if (this .hasFogCoords)
            shaderNode .enableFogDepthAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_FOG_COORD_OFFSET);

         if (geometryContext .colorMaterial)
         {
            if (geometryContext === this)
               shaderNode .enableColorAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_COLOR_OFFSET);
            else
               shaderNode .enableColorAttribute (gl, instances, instancesStride, colorOffset, 1);
         }

         if (this .hasNormals)
         {
            if (this .hasTangents)
               shaderNode .enableTangentAttribute (gl, this .lineTrianglesBuffer2, DISPLAY_NORMAL_STRIDE, DISPLAY_TANGENT_OFFSET);

            shaderNode .enableNormalAttribute (gl, this .lineTrianglesBuffer2, DISPLAY_NORMAL_STRIDE, DISPLAY_NORMAL_OFFSET);
         }

         shaderNode .enableVertexAttribute (gl, this .lineTrianglesBuffer1, DISPLAY_STRIDE, DISPLAY_VERTEX_OFFSET);

         shaderNode .enableIntAttrib   (gl, "x3d_LineID",          this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_LINE_ID_OFFSET);
         shaderNode .enableIntAttrib   (gl, "x3d_OtherCoordIndex", this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_COORD_INDEX_2_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_OtherVertex",     this .lineTrianglesBuffer1, 4, DISPLAY_STRIDE, DISPLAY_OTHER_VERTEX_OFFSET);
         shaderNode .enableFloatAttrib (gl, "x3d_NormalSign",      this .lineTrianglesBuffer1, 1, DISPLAY_STRIDE, DISPLAY_SIGN_OFFSET);

         this .updateInstances = false;
      }

      gl .frontFace (gl .CCW);
      gl .enable (gl .CULL_FACE);
      gl .drawArraysInstanced (primitiveMode, 0, this .vertexCount * 3, shapeNode .getNumInstances ());

      // Disable render mode nodes.

      for (const node of renderModeNodes)
         node .disable (gl);

      // Reset texture units.

      browser .resetTextureUnits ();
   },
});

Object .defineProperties (X3DLineGeometryNode, X3DNode .getStaticProperties ("X3DLineGeometryNode", "Rendering", 1));

export default X3DLineGeometryNode;
