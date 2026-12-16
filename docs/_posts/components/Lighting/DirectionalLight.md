---
title: DirectionalLight
date: 2023-01-07
nav: components-Lighting
categories: [components, Lighting]
tags: [DirectionalLight, Lighting, VRML]
---
<style>
.post h3 {
  word-spacing: 0.2em;
}
</style>

## Overview

**DirectionalLight** defines parallel light rays that illuminate geometric shapes. X3D lights illuminate all geometry except lines and points. By default, light scope only illuminates peer geometry and children nodes within the scene graph hierarchy. No source location is needed since rays are parallel from an infinitely distant source. **DirectionalLight** intensity does not attenuate with distance.

The **DirectionalLight** node belongs to the [Lighting](/x_ite/components/overview/#lighting) component and requires at least support level **1,** its default container field is *children.* It is available since VRML 2.0 and from X3D version 3.0 or higher.

## Hierarchy

```
+ X3DNode
  + X3DChildNode
    + X3DLightNode
      + DirectionalLight
```

## Fields

| Type | Access Type | Name | Default Value |
| ---- | ----------- | ---- | ------------- |
| SFNode | [in, out] | [metadata](#fields-metadata) | NULL |
| SFBool | [in, out] | [global](#fields-global) | FALSE |
| SFBool | [in, out] | [on](#fields-on) | TRUE |
| SFColor | [in, out] | [color](#fields-color) | 1 1 1 |
| SFFloat | [in, out] | [intensity](#fields-intensity) | 1 |
| SFFloat | [in, out] | [ambientIntensity](#fields-ambientIntensity) | 0 |
| SFVec3f | [in, out] | [direction](#fields-direction) | 0 0 -1 |
| SFBool | [in, out] | [shadows](#fields-shadows) | FALSE |
| SFColor | [in, out] | [shadowColor](#fields-shadowColor) | 0 0 0 |
| SFFloat | [in, out] | [shadowIntensity](#fields-shadowIntensity) | 1 |
| SFFloat | [in, out] | [shadowBias](#fields-shadowBias) | 0.005 |
| SFInt32 | [ ] | [shadowMapSize](#fields-shadowMapSize) | 1024 |
{: .fields }

### SFNode [in, out] **metadata** NULL <small>[X3DMetadataObject]</small>
{: #fields-metadata }

Information about this node can be contained in a [MetadataBoolean](/x_ite/components/core/metadataboolean/), [MetadataDouble](/x_ite/components/core/metadatadouble/), [MetadataFloat](/x_ite/components/core/metadatafloat/), [MetadataInteger](/x_ite/components/core/metadatainteger/), [MetadataString](/x_ite/components/core/metadatastring/) or [MetadataSet](/x_ite/components/core/metadataset/) node.

#### Hint

- [X3D Architecture 7.2.4 Metadata](https://www.web3d.org/specifications/X3Dv4/ISO-IEC19775-1v4-IS/Part01/components/core.html#Metadata)

### SFBool [in, out] **global** FALSE
{: #fields-global }

Global lights illuminate all objects within their volume of lighting influence. Scoped lights only illuminate objects within the same transformation hierarchy.

#### Warning

- **DirectionalLight** default *global*=false to limit scope and avoid inadvertently illuminating every object in a large scene. [PointLight](/x_ite/components/lighting/pointlight/) and [SpotLight](/x_ite/components/lighting/spotlight/) default *global*=true since their effects are each limited by maximum radius value.

### SFBool [in, out] **on** TRUE
{: #fields-on }

Enables/disables this light source.

### SFColor [in, out] **color** 1 1 1 <small>[0,1]</small>
{: #fields-color }

*color* of light, applied to colors of objects.

#### Hint

- [X3D Scene Authoring Hints, Color](https://www.web3d.org/x3d/content/examples/X3dSceneAuthoringHints.html#Color)

### SFFloat [in, out] **intensity** 1 <small>[0,∞)</small>
{: #fields-intensity }

Brightness of direct emission from the light.

#### Warning

- Values greater than 1.0 require X3D version='4.0' or greater.

### SFFloat [in, out] **ambientIntensity** 0 <small>[0,1]</small>
{: #fields-ambientIntensity }

Brightness of ambient (nondirectional background) emission from the light.

#### Hint

- In Interchange profile this field may be ignored, applying the default value regardless.

### SFVec3f [in, out] **direction** 0 0 -1 <small>(-∞,∞)</small>
{: #fields-direction }

Orientation vector of light relative to local coordinate system.

#### Hint

- Animate *direction* to simulate time-of-day sunlight effects.

### SFBool [in, out] **shadows** FALSE
{: #fields-shadows }

*shadows* field indicates whether or not this light casts a shadow behind illuminated X3DShapeNode geometry.

### SFColor [in, out] **shadowColor** 0 0 0 <small>[0,1]</small> <small class="blue">non-standard</small>
{: #fields-shadowColor }

Color of shadow, applied to colors of objects. A value of `0 0 0` produces a black shadow, while a value of `1 1 1` produces a white shadow.

### SFFloat [in, out] **shadowIntensity** 1 <small>[0,1]</small>
{: #fields-shadowIntensity }

*shadowIntensity* field defines how much light is obscured by shapes that cast shadows, ranging from 0 (light not obscured, no visible shadows) to 1 (light completely obscured, full-intensity shadows).

### SFFloat [in, out] **shadowBias** 0.005 <small>[0,1]</small> <small class="blue">non-standard</small>
{: #fields-shadowBias }

The shadowBias value controls the visibility of *shadow acne*. Increasing the bias value can reduce shadow acne, but may also cause shadows to appear detached from the objects casting them. Decreasing the bias value can improve shadow attachment, but may also increase shadow acne.

### SFInt32 [ ] **shadowMapSize** 1024 <small>[0,∞)</small> <small class="blue">non-standard</small>
{: #fields-shadowMapSize }

Size of the shadow map in pixels. A higher resolution shadow map can produce more detailed shadows, but may also require more memory and processing power. The value must be a power of two (e.g., 256, 512, 1024, 2048).

## Advice

### Hints

- Lights have no visible shape themselves and lighting effects continue through any intermediate geometry.
- Animate direction to simulate time-of-day sunlight effects.
- The bound [NavigationInfo](/x_ite/components/navigation/navigationinfo/) controls whether the user headlight is enabled on/off.
- In Interchange profile light might not be scoped by parent [Group](/x_ite/components/grouping/group/) or [Transform](/x_ite/components/grouping/transform/).

## Example

<x3d-canvas class="buttons-bl" src="https://create3000.github.io/media/examples/Lighting/DirectionalLight/DirectionalLight.x3d" contentScale="auto" update="auto">
  <img src="https://create3000.github.io/media/examples/Lighting/DirectionalLight/screenshot.avif" alt="DirectionalLight"/>
</x3d-canvas>

- [Download ZIP Archive](https://create3000.github.io/media/examples/Lighting/DirectionalLight/DirectionalLight.zip)
- [View Source in Playground](/x_ite/playground/?url=https://create3000.github.io/media/examples/Lighting/DirectionalLight/DirectionalLight.x3d)
{: .example-links }

## Browser Compatibility

| Castle Game Engine | FreeWRL | X_ITE X3D Browser | X3D-Edit | X3DOM |
|--------------------|---------|-------------------|----------|-------|
| <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> |
{: .browser-compatibility }

## See Also

- [X3D Specification of DirectionalLight Node](https://www.web3d.org/documents/specifications/19775-1/V4.0/Part01/components/lighting.html#DirectionalLight)
- [X_ITE VRML Viewer](/x_ite/tutorials/vrml-viewer/)
