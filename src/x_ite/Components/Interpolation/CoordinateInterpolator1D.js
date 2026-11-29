import Fields               from "../../Fields.js";
import X3DFieldDefinition   from "../../Base/X3DFieldDefinition.js";
import FieldDefinitionArray from "../../Base/FieldDefinitionArray.js";
import X3DNode              from "../Core/X3DNode.js";
import X3DInterpolatorNode  from "./X3DInterpolatorNode.js";
import X3DConstants         from "../../Base/X3DConstants.js";

/**
 * THIS NODE IS STILL EXPERIMENTAL.
 */

function CoordinateInterpolator1D (executionContext)
{
   X3DInterpolatorNode .call (this, executionContext);

   this .addType (X3DConstants .CoordinateInterpolator1D);
}

Object .assign (Object .setPrototypeOf (CoordinateInterpolator1D .prototype, X3DInterpolatorNode .prototype),
{
   set_keyValue__ ()
   {
      // If there already was an set_fraction event in this frame, send a new value_changed to prevent glitches.
      if (this ._set_fraction .getModificationTime () >= this .getBrowser () .getCurrentTime ())
         this .set_fraction__ ();
   },
   interpolate (index0, index1, weight)
   {
      this .interpolateArray (index0, index1, weight, 1);
   },
});

Object .defineProperties (CoordinateInterpolator1D,
{
   ... X3DNode .getStaticProperties ("CoordinateInterpolator1D", "Interpolation", 5, "children", "4.1"),
   fieldDefinitions:
   {
      value: new FieldDefinitionArray ([
         new X3DFieldDefinition (X3DConstants .inputOutput, "metadata",      new Fields .SFNode ()),
         new X3DFieldDefinition (X3DConstants .inputOnly,   "set_fraction",  new Fields .SFFloat ()),
         new X3DFieldDefinition (X3DConstants .inputOutput, "key",           new Fields .MFFloat ()),
         new X3DFieldDefinition (X3DConstants .inputOutput, "keyValue",      new Fields .MFFloat ()),
         new X3DFieldDefinition (X3DConstants .outputOnly,  "value_changed", new Fields .MFFloat ()),
      ]),
      enumerable: true,
   },
});

export default CoordinateInterpolator1D;
