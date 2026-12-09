---
title: HAnimPose
date: 2023-01-31
nav: components-HAnim
categories: [components, HAnim]
tags: [HAnimPose, HAnim]
---
<style>
.post h3 {
   word-spacing: 0.2em;
}
</style>

## Overview

**HAnimPose** nodes support setting [HAnimJoint](/x_ite/components/hanim/hanimjoint/) values in a corresponding [HAnimHumanoid](/x_ite/components/hanim/hanimhumanoid/) skeleton.

The **HAnimPose** node belongs to the [HAnim](/x_ite/components/overview/#hanim) component and requires at least support level **3,** its default container field is *children.* It is available from X3D version 4.1 or higher.

>**Info:** Please note that this node is still **experimental**, i.e. the functionality of this node may change in future versions of X_ITE.
{: .prompt-info }

## Hierarchy

```
+ X3DNode
  + X3DChildNode
    + HAnimPose
```

## Fields

| Type | Access Type | Name | Default Value |
| ---- | ----------- | ---- | ------------- |
| SFNode | [in, out] | [metadata](#fields-metadata) | NULL |
| SFString | [in, out] | [description](#fields-description) | "" |
| SFString | [in, out] | [name](#fields-name) | "" |
| SFInt32 | [in, out] | [loa](#fields-loa) | -1 |
| SFBool | [in, out] | [enabled](#fields-enabled) | TRUE |
| SFTime | [in, out] | [transitionDuration](#fields-transitionDuration) | 0 |
| SFBool | [in] | [resetAllJoints](#fields-resetAllJoints) |  |
| SFBool | [in] | [commencePose](#fields-commencePose) |  |
| SFTime | [in] | [set_startTime](#fields-set_startTime) |  |
| SFFloat | [in] | [set_fraction](#fields-set_fraction) |  |
| SFBool | [out] | [isActive](#fields-isActive) |  |
| MFNode | [in, out] | [children](#fields-children) | [ ] |
{: .fields }

### SFNode [in, out] **metadata** NULL <small>[X3DMetadataObject]</small>
{: #fields-metadata }

Information about this node can be contained in a [MetadataBoolean](/x_ite/components/core/metadataboolean/), [MetadataDouble](/x_ite/components/core/metadatadouble/), [MetadataFloat](/x_ite/components/core/metadatafloat/), [MetadataInteger](/x_ite/components/core/metadatainteger/), [MetadataString](/x_ite/components/core/metadatastring/) or [MetadataSet](/x_ite/components/core/metadataset/) node.

#### Hint

- [X3D Architecture 7.2.4 Metadata](https://www.web3d.org/specifications/X3Dv4/ISO-IEC19775-1v4-IS/Part01/components/core.html#Metadata)

### SFString [in, out] **description** ""
{: #fields-description }

Author-provided prose that describes intended purpose of this node.

#### Hint

- Many XML tools substitute XML character references for special characters automatically if needed within an attribute value (such as &amp;#38; for &amp; ampersand character, or &amp;#34; for " quotation-mark character).

### SFString [in, out] **name** ""
{: #fields-name }

Unique *name* attribute must be defined so that **HAnimPose** node can be identified at run time for animation purposes.

### SFInt32 [in, out] **loa** -1 <small>[-1,5]</small>
{: #fields-loa }

Level Of Articulation 0..4 indicates complexity and detail of joints for given humanoid skeletal hierarchy.

#### Hints

- *loa* value of -1 indicates that no LOA conformance is provided.
- [Humanoid Animation (HAnim) Specification, Part 1 Architecture, 4.8.4 Levels of articulation](https://www.web3d.org/specifications/X3Dv4Draft/ISO-IEC19774/ISO-IEC19774-2/ISO-IEC19774-2v2.1/ISO-IEC19774-2v2.1-WD/Architecture/concepts.html#LevelsOfArticulation)

### SFBool [in, out] **enabled** TRUE
{: #fields-enabled }

Enables/disables node operation.

### SFTime [in, out] **transitionDuration** 0 <small>(0,∞)</small>
{: #fields-transitionDuration }

Duration in seconds for animating a pose transition.

### SFBool [in] **resetAllJoints**
{: #fields-resetAllJoints }

*resetAllJoints* is an input boolean event that zeroes all Joint objects in the skeleton field to their default values, matching the default binding pose (i.e. the I pose).

#### Warning

- It is an error to define this transient inputOnly field in an X3D file, instead only use it a destination for ROUTE events.

### SFBool [in] **commencePose**
{: #fields-commencePose }

*commencePose* is an input boolean event that triggers the animation of Joint values to achieve the pose.

#### Warning

- It is an error to define this transient inputOnly field in an X3D file, instead only use it a destination for ROUTE events.

### SFTime [in] **set_startTime**
{: #fields-set_startTime }

*set_startTime* is an input event that commences the animation of Joint objects in the parent Humanoid object.

#### Warnings

- It is an error to define this transient inputOnly field in an X3D file, instead only use it a destination for ROUTE events.
- Avoid setting any initial value in an X3D model since timestamps always vary at user runtime.

### SFFloat [in] **set_fraction**
{: #fields-set_fraction }

Setting *fraction* in range [0,1] provides an input event that allows gradual change of each joint in the pose, where 0 indicates no change and 1 indicates fully changed.

#### Warning

- It is an error to define this transient inputOnly field in an X3D file, instead only use it a destination for ROUTE events.

### SFBool [out] **isActive**
{: #fields-isActive }

*isActive* true/false events are sent when pose animation starts/stops.

#### Warning

- It is an error to define this transient outputOnly field in an X3D file, instead only use it a source for ROUTE events.

### MFNode [in, out] **children** [ ] <small>[HAnimJoint]</small>
{: #fields-children }

The *children* field lists all [HAnimJoint](/x_ite/components/hanim/hanimjoint/) nodes making up this pose. Contained [HAnimJoint](/x_ite/components/hanim/hanimjoint/) nodes provide center, rotation, and scale values which are applied to corresponding [HAnimJoint](/x_ite/components/hanim/hanimjoint/) nodes with the same name in the parent [HAnimHumanoid](/x_ite/components/hanim/hanimhumanoid/) skeleton.

#### Warnings

- These nodes must be independent of [HAnimHumanoid](/x_ite/components/hanim/hanimhumanoid/) skeleton joints, do not re-USE any skeleton [HAnimJoint](/x_ite/components/hanim/hanimjoint/) nodes.
- No other node types are allowed in the **HAnimPose** *children* field.

## Advice

### Hints

- [HAnim Architecture draft version 2.1, clause 4.10.3 Poses](https://www.web3d.org/specifications/X3Dv4Draft/ISO-IEC19774/ISO-IEC19774-1/ISO-IEC19774-1v2.1/ISO-IEC19774-1v2.1-WD/Architecture/concepts.html#Poses)
- [HAnim Architecture draft version 2.1, 6.5 Pose](https://www.web3d.org/specifications/X3Dv4Draft/ISO-IEC19774/ISO-IEC19774-1/ISO-IEC19774-1v2.1/ISO-IEC19774-1v2.1-WD/Architecture/ObjectInterfaces.html#Pose)
- [X3D HAnim component draft version 4.1](https://www.web3d.org/specifications/X3Dv4Draft/ISO-IEC19775-1v4.1-CD/Part01/components/hanim.html#HAnimPose)

## Browser Compatibility

| Castle Game Engine | FreeWRL | X_ITE X3D Browser | X3D-Edit | X3DOM |
|--------------------|---------|-------------------|----------|-------|
| <i class="fa-solid fa-circle-xmark red" title="Not Supported"></i> | <i class="fa-solid fa-circle-xmark red" title="Not Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-xmark red" title="Not Supported"></i> |
{: .browser-compatibility }

## See Also

- [X3D Specification of HAnimPose Node](https://www.web3d.org/specifications/X3Dv4Draft/ISO-IEC19775-1v4.1-CD/Part01/components/hanim.html#HAnimPose)
