import SFScalar            from "./SFScalar.js";
import SFColor             from "./SFColor.js";
import SFColorRGBA         from "./SFColorRGBA.js";
import SFImage             from "./SFImage.js";
import SFMatrix3           from "./SFMatrix3.js";
import SFMatrix4           from "./SFMatrix4.js";
import SFNode              from "./SFNode.js";
import SFQuaternion        from "./SFQuaternion.js";
import SFRotation          from "./SFRotation.js";
import SFVec2              from "./SFVec2.js";
import SFVec3              from "./SFVec3.js";
import SFVec4              from "./SFVec4.js";
import X3DArrayField       from "../Base/X3DArrayField.js";
import X3DObjectArrayField from "../Base/X3DObjectArrayField.js";
import X3DTypedArrayField  from "../Base/X3DTypedArrayField.js";
import Matrix3             from "../../standard/Math/Numbers/Matrix3.js";
import Matrix4             from "../../standard/Math/Numbers/Matrix4.js";
import Rotation4           from "../../standard/Math/Numbers/Rotation4.js";
import Vector4             from "../../standard/Math/Numbers/Vector4.js";

const
   { SFBool, SFDouble, SFFloat, SFInt32, SFString, SFTime, SFHalf } = SFScalar,
   { SFMatrix3d, SFMatrix3f } = SFMatrix3,
   { SFMatrix4d, SFMatrix4f } = SFMatrix4,
   { SFVec2d, SFVec2f }       = SFVec2,
   { SFVec3d, SFVec3f }       = SFVec3,
   { SFVec4d, SFVec4f }       = SFVec4;

/*
 *  MFNode
 */

function MFNode (... args)
{
   return X3DObjectArrayField .call (this, args);
}

Object .assign (Object .setPrototypeOf (MFNode .prototype, X3DObjectArrayField .prototype),
{
   getSingleType ()
   {
      return SFNode;
   },
   copy (instance)
   {
      if (instance)
      {
         const copy = new MFNode ();

         for (const node of this .getValue ())
            copy .push (node .copy (instance));

         return copy;
      }
      else
      {
         return X3DObjectArrayField .prototype .copy .call (this);
      }
   },
   toStream (generator)
   {
      const
         target = this .getTarget (),
         array  = target .getValue (),
         length = array .length;

      switch (length)
      {
         case 0:
         {
            generator .string += "[";
            generator .TidySpace ();
            generator .string += "]";
            break;
         }
         case 1:
         {
            array [0] .toStream (generator);
            break;
         }
         default:
         {
            generator .string += "[";
            generator .TidyBreak ();
            generator .IncIndent ();

            for (let i = 0; i < length; ++ i)
            {
               generator .Indent ();
               array [i] .toStream (generator);
               generator .TidyBreak ();
            }

            generator .DecIndent ();
            generator .Indent ();
            generator .string += "]";
            break;
         }
      }
   },
   toVRMLStream (generator)
   {
      const
         target = this .getTarget (),
         array  = target .getValue (),
         length = array .length;

      switch (length)
      {
         case 0:
         {
            generator .string += "[";
            generator .TidySpace ();
            generator .string += "]";
            break;
         }
         case 1:
         {
            array [0] .toVRMLStream (generator);
            break;
         }
         default:
         {
            generator .string += "[";
            generator .TidyBreak ();
            generator .IncIndent ();

            for (const element of array)
            {
               generator .Indent ();
               element .toVRMLStream (generator);
               generator .TidyBreak ();
            }

            generator .DecIndent ();
            generator .Indent ();
            generator .string += "]";
            break;
         }
      }
   },
   toXMLStream (generator)
   {
      const
         target = this .getTarget (),
         length = target .length;

      if (length)
      {
         const
            array = target .getValue (),
            last  = length - 1;

         for (let i = 0; i < last; ++ i)
         {
            const node = array [i] .getValue ();

            if (node)
            {
               node .toXMLStream (generator);
            }
            else
            {
               generator .openTag ("NULL");
               generator .containerField ();
               generator .closeTag ("NULL");
            }

            generator .TidyBreak ();
         }

         const node = array .at (-1) .getValue ();

         if (node)
         {
            node .toXMLStream (generator);
         }
         else
         {
            generator .openTag ("NULL");
            generator .containerField ();
            generator .closeTag ("NULL");
         }
      }
   },
   toJSONStream (generator)
   {
      const
         target = this .getTarget (),
         length = target .length;

      if (length)
      {
         const
            array = target .getValue (),
            last  = length - 1;

         generator .string += '[';
         generator .TidyBreak ();
         generator .IncIndent ();

         for (let i = 0; i < last; ++ i)
         {
            generator .Indent ();

            if (array [i])
               array [i] .toJSONStreamValue (generator);
            else
               generator .string += 'null';

            generator .string += ',';
            generator .TidyBreak ();
         }

         generator .Indent ();

         if (array .at (-1))
            array .at (-1) .toJSONStreamValue (generator);
         else
            generator .string += 'null';

         generator .TidyBreak ();
         generator .DecIndent ();
         generator .Indent ();
         generator .string += ']';
      }
      else
      {
         generator .string += '[';
         generator .TidySpace ();
         generator .string += ']';
      }
   },
   dispose ()
   {
      const target = this .getTarget ();

      target .resize (0, undefined, true);
      target .processInterests ();

      X3DObjectArrayField .prototype .dispose .call (target);
   },
});

for (const key of Object .keys (MFNode .prototype))
   Object .defineProperty (MFNode .prototype, key, { enumerable: false });

X3DArrayField .addStaticProperties (MFNode, "MFNode");

function MFString (... args)
{
   return X3DObjectArrayField .call (this, args);
}

Object .assign (Object .setPrototypeOf (MFString .prototype, X3DObjectArrayField .prototype),
{
   getSingleType ()
   {
      return SFString;
   },
   toXMLStream (generator, sourceText = false)
   {
      const
         target = this .getTarget (),
         length = target .length;

      if (length)
      {
         const value = target .getValue ();

         for (let i = 0, n = length - 1; i < n; ++ i)
         {
            generator .string += "\"";
            value [i] .toXMLStream (generator, sourceText);
            generator .string += "\"";
            generator .Comma ();
            generator .TidySpace ();
         }

         generator .string += "\"";
         value .at (-1) .toXMLStream (generator, sourceText);
         generator .string += "\"";
      }
   },
});

for (const key of Object .keys (MFString .prototype))
   Object .defineProperty (MFString .prototype, key, { enumerable: false });

X3DArrayField .addStaticProperties (MFString, "MFString");

/**
 * MFImage
 */

function MFImage (... args)
{
   return X3DObjectArrayField .call (this, args);
}

Object .assign (Object .setPrototypeOf (MFImage .prototype, X3DObjectArrayField .prototype),
{
   getSingleType ()
   {
      return SFImage;
   },
   setValue (value)
   {
      if (value .length && !(value [0] instanceof SFImage))
      {
         const
            target = this .getTarget (),
            array  = target .getValue ();

         this .length = 0;

         while (value .length)
         {
            const
               width  = value .shift (),
               height = value .shift (),
               comp   = value .shift (),
               pixels = value .splice (0, width * height),
               field  = new SFImage (width, height, comp, pixels);

            target .addChildObject (field);
            array .push (field);
         }

         target .addEvent ();
      }
      else
      {
         X3DObjectArrayField .prototype .setValue .call (this, value);
      }
   },
   flat ()
   {
      return Array .from (this, element => Array .from (element)) .flat ();
   },
   sort (compareFn)
   {
      const target = this .getTarget ();

      target .getValue () .sort (compareFn);
      target .addEvent ();

      return this;
   },
});

for (const key of Object .keys (MFImage .prototype))
   Object .defineProperty (MFImage .prototype, key, { enumerable: false });

X3DArrayField .addStaticProperties (MFImage, "MFImage");

function TypedArrayTemplate (TypeName, SingleType, ValueType, ArrayType, Components, singleValue)
{
   function ArrayField (... args)
   {
      return X3DTypedArrayField .call (this, args);
   }

   Object .assign (Object .setPrototypeOf (ArrayField .prototype, X3DTypedArrayField .prototype),
   {
      getSingleValue ()
      {
         return singleValue;
      },
      getSingleType ()
      {
         return SingleType;
      },
      getValueType ()
      {
         return ValueType;
      },
      getArrayType ()
      {
         return ArrayType;
      },
      getComponents ()
      {
         return Components;
      },
   });

   for (const key of Object .keys (ArrayField .prototype))
      Object .defineProperty (ArrayField .prototype, key, { enumerable: false });

   X3DArrayField .addStaticProperties (ArrayField, TypeName);

   return ArrayField;
}

const Value = value => value;

const ArrayFields =
{
   MFBool:       TypedArrayTemplate ("MFBool",       SFBool,       Boolean,      Uint8Array,   1),
   MFColor:      TypedArrayTemplate ("MFColor",      SFColor,      SFColor,      Float32Array, 3),
   MFColorRGBA:  TypedArrayTemplate ("MFColorRGBA",  SFColorRGBA,  SFColorRGBA,  Float32Array, 4),
   MFDouble:     TypedArrayTemplate ("MFDouble",     SFDouble,     Value,        Float64Array, 1),
   MFFloat:      TypedArrayTemplate ("MFFloat",      SFFloat,      Value,        Float32Array, 1),
   MFImage,
   MFInt32:      TypedArrayTemplate ("MFInt32",      SFInt32,      Value,        Int32Array,   1),
   MFMatrix3d:   TypedArrayTemplate ("MFMatrix3d",   SFMatrix3d,   SFMatrix3d,   Float64Array, 9,  Matrix3 .IDENTITY),
   MFMatrix3f:   TypedArrayTemplate ("MFMatrix3f",   SFMatrix3f,   SFMatrix3f,   Float32Array, 9,  Matrix3 .IDENTITY),
   MFMatrix4d:   TypedArrayTemplate ("MFMatrix4d",   SFMatrix4d,   SFMatrix4d,   Float64Array, 16, Matrix4 .IDENTITY),
   MFMatrix4f:   TypedArrayTemplate ("MFMatrix4f",   SFMatrix4f,   SFMatrix4f,   Float32Array, 16, Matrix4 .IDENTITY),
   MFNode,
   MFQuaternion: TypedArrayTemplate ("MFQuaternion", SFQuaternion, SFQuaternion, Float64Array, 4),
   MFRotation:   TypedArrayTemplate ("MFRotation",   SFRotation,   SFRotation,   Float64Array, 4,  Rotation4  .IDENTITY),
   MFString,
   MFTime:       TypedArrayTemplate ("MFTime",       SFTime,       Value,        Float64Array, 1,  -1),
   MFVec2d:      TypedArrayTemplate ("MFVec2d",      SFVec2d,      SFVec2d,      Float64Array, 2),
   MFVec2f:      TypedArrayTemplate ("MFVec2f",      SFVec2f,      SFVec2f,      Float32Array, 2),
   MFVec3d:      TypedArrayTemplate ("MFVec3d",      SFVec3d,      SFVec3d,      Float64Array, 3),
   MFVec3f:      TypedArrayTemplate ("MFVec3f",      SFVec3f,      SFVec3f,      Float32Array, 3),
   MFVec4d:      TypedArrayTemplate ("MFVec4d",      SFVec4d,      SFVec4d,      Float64Array, 4,  Vector4 .W_AXIS),
   MFVec4f:      TypedArrayTemplate ("MFVec4f",      SFVec4f,      SFVec4f,      Float32Array, 4,  Vector4 .W_AXIS),

   // Internal Use
   MFHalf:       TypedArrayTemplate ("MFHalf",       SFHalf,       Value,        Float16Array, 1),
};

export default ArrayFields;
