import Appearance        from "../../Components/Shape/Appearance.js";
import PointProperties   from "../../Components/Shape/PointProperties.js";
import LineProperties    from "../../Components/Shape/LineProperties.js";
import UnlitMaterial     from "../../Components/Shape/UnlitMaterial.js";
import ImageTexture      from "../../Components/Texturing/ImageTexture.js";
import TextureProperties from "../../Components/Texturing/TextureProperties.js";
import URLs              from "../Networking/URLs.js";

const
   _linetypeTextures          = Symbol (),
   _hatchStyleTextures        = Symbol (),
   _defaultAppearance         = Symbol (),
   _defaultPointProperties    = Symbol (),
   _defaultLineProperties     = Symbol (),
   _defaultMaterial           = Symbol (),
   _lineFillTextureProperties = Symbol (),
   _lineTransformShaderNode   = Symbol (),
   _lineTransformFeedback     = Symbol ();

function X3DShapeContext ()
{
   this [_lineTransformShaderNode] = [ ];
   this [_hatchStyleTextures]      = [ ];
}

Object .assign (X3DShapeContext .prototype,
{
   getDefaultAppearance ()
   {
      return this [_defaultAppearance] ??= (() =>
      {
         const defaultAppearance = new Appearance (this .getPrivateScene ());

         defaultAppearance .setup ();

         return defaultAppearance;
      })();
   },
   getDefaultPointProperties ()
   {
      return this [_defaultPointProperties] ??= (() =>
      {
         const defaultPointProperties = new PointProperties (this .getPrivateScene ());

         defaultPointProperties .setup ();

         return defaultPointProperties;
      })();
   },
   getDefaultLineProperties ()
   {
      return this [_defaultLineProperties] ??= (() =>
      {
         const defaultLineProperties = new LineProperties (this .getPrivateScene ());

         defaultLineProperties ._applied = false;

         defaultLineProperties .setup ();

         return defaultLineProperties;
      })();
   },
   getDefaultMaterial ()
   {
      return this [_defaultMaterial] ??= (() =>
      {
         const defaultMaterial = new UnlitMaterial (this .getPrivateScene ());

         defaultMaterial .setup ();

         return defaultMaterial;
      })();
   },
   getLinetypeTexture ()
   {
      return this [_linetypeTextures] ??= (() =>
      {
         const linetypeTextures = new ImageTexture (this .getPrivateScene ());

         linetypeTextures ._url [0]           = URLs .getLinetypeURL ();
         linetypeTextures ._textureProperties = this .getLineFillTextureProperties ();

         linetypeTextures .setup ();

         return linetypeTextures;
      })();
   },
   getHatchStyleTexture (index)
   {
      return this [_hatchStyleTextures] [index] ??= (() =>
      {
         const hatchStyleTexture = new ImageTexture (this .getPrivateScene ());

         hatchStyleTexture ._url [0]           = URLs .getHatchingURL (index);
         hatchStyleTexture ._textureProperties = this .getLineFillTextureProperties ();

         hatchStyleTexture .setup ();

         return hatchStyleTexture;
      })();
   },
   getLineFillTextureProperties ()
   {
      return this [_lineFillTextureProperties] ??= (() =>
      {
         const lineFillTextureProperties = new TextureProperties (this .getPrivateScene ());

         lineFillTextureProperties ._minificationFilter  = "NEAREST_PIXEL";
         lineFillTextureProperties ._magnificationFilter = "NEAREST_PIXEL";

         lineFillTextureProperties .setup ();

         return lineFillTextureProperties;
      })();
   },
   getLineTransformShader (pass)
   {
      return this [_lineTransformShaderNode] [pass] ??= this .createLineTransformShader (pass);
   },
   createLineTransformShader (pass)
   {
      const options = [`X3D_PASS_${pass}`];

      const transformFeedbackVaryings = [
         [
            "lineID0", "coordIndex0", "otherCoordIndex0", "fogDepth0", "color0", "vertex0", "otherVertex0", "normalSign0", "lengthSoFar0",
            "lineID1", "coordIndex1", "otherCoordIndex1", "fogDepth1", "color1", "vertex1", "otherVertex1", "normalSign1", "lengthSoFar1",
            "lineID2", "coordIndex2", "otherCoordIndex2", "fogDepth2", "color2", "vertex2", "otherVertex2", "normalSign2", "lengthSoFar2",
         ],
         [
            "tangent0", "normal0",
            "tangent1", "normal1",
            "tangent2", "normal2",
         ],
      ] [pass - 1];

      return this .createShader ({
         name: "LineTransform",
         vertexShader: "LineTransform",
         fragmentShader: "LineTransform",
         options,
         transformFeedbackVaryings,
      });
   },
   getLineTransformFeedback ()
   {
      return this [_lineTransformFeedback] ??= (() =>
      {
         const gl = this .getContext ();

         const lineTransformFeedback = gl .createTransformFeedback ();

         return lineTransformFeedback;
      })();
   },
});

export default X3DShapeContext;
