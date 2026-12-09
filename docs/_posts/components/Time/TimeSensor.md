---
title: TimeSensor
date: 2023-01-07
nav: components-Time
categories: [components, Time]
tags: [TimeSensor, Time, VRML]
---
<style>
.post h3 {
  word-spacing: 0.2em;
}
</style>

## Overview

**TimeSensor** continuously generates events as time passes. Typical use: ROUTE thisTimeSensorDEF.fraction_changed TO someInterpolatorDEF.set_fraction.

The **TimeSensor** node belongs to the [Time](/x_ite/components/overview/#time) component and requires at least support level **1,** its default container field is *children.* It is available since VRML 2.0 and from X3D version 3.0 or higher.

## Hierarchy

```
+ X3DNode
  + X3DChildNode
    + X3DTimeDependentNode
      + TimeSensor (X3DSensorNode)*
```

\* Derived from multiple interfaces.
{: .small }

## Fields

| Type | Access Type | Name | Default Value |
| ---- | ----------- | ---- | ------------- |
| SFNode | [in, out] | [metadata](#fields-metadata) | NULL |
| SFString | [in, out] | [description](#fields-description) | "" |
| SFBool | [in, out] | [enabled](#fields-enabled) | TRUE |
| SFTime | [in, out] | [cycleInterval](#fields-cycleInterval) | 1 |
| SFBool | [in, out] | [loop](#fields-loop) | FALSE |
| SFBool | [in, out] | [reverse](#fields-reverse) | FALSE |
| SFTime | [in, out] | [startTime](#fields-startTime) | 0 |
| SFTime | [in, out] | [resumeTime](#fields-resumeTime) | 0 |
| SFTime | [in, out] | [pauseTime](#fields-pauseTime) | 0 |
| SFTime | [in, out] | [stopTime](#fields-stopTime) | 0 |
| SFBool | [out] | [isPaused](#fields-isPaused) |  |
| SFBool | [out] | [isActive](#fields-isActive) |  |
| SFTime | [out] | [cycleTime](#fields-cycleTime) |  |
| SFBool | [out] | [cycleComplete](#fields-cycleComplete) |  |
| SFTime | [out] | [cycleCompleteTime](#fields-cycleCompleteTime) |  |
| SFInt32 | [out] | [cycleCount](#fields-cycleCount) |  |
| SFFloat | [out] | [fraction_changed](#fields-fraction_changed) |  |
| SFTime | [out] | [elapsedTime](#fields-elapsedTime) |  |
| SFTime | [out] | [time](#fields-time) |  |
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

### SFBool [in, out] **enabled** TRUE
{: #fields-enabled }

Enables/disables node operation.

### SFTime [in, out] **cycleInterval** 1 <small>(0,∞)</small>
{: #fields-cycleInterval }

*cycleInterval* is loop duration in seconds.

#### Hints

- In Interchange profile **TimeSensor** may be ignored if *cycleInterval* \< 0.01 second.
- *cycleInterval* is a nonnegative SFTime duration interval, not an absolute clock time.

#### Warning

- An active **TimeSensor** node ignores set_cycleInterval and set_startTime events.

### SFBool [in, out] **loop** FALSE
{: #fields-loop }

Repeat indefinitely when *loop*=true, repeat only once when *loop*=false.

### SFBool [in, out] **reverse** FALSE
{: #fields-reverse }

Reverse *fraction_changed* events.

### SFTime [in, out] **startTime** 0 <small>(-∞,∞)</small>
{: #fields-startTime }

When time now \>= *startTime*, isActive becomes true and **TimeSensor** becomes active. Absolute time: number of seconds since January 1, 1970, 00:00:00 GMT.

#### Hint

- ROUTE a time value matching system clock to this field, such as output event from [TouchSensor](/x_ite/components/pointingdevicesensor/touchsensor/) touchTime or [TimeTrigger](/x_ite/components/eventutilities/timetrigger/) triggerTime.

#### Warning

- Avoid setting any initial value in an X3D model since timestamps always vary at user runtime.

### SFTime [in, out] **resumeTime** 0 <small>(-∞,∞)</small>
{: #fields-resumeTime }

When *resumeTime* becomes \<= time now, isPaused becomes false and **TimeSensor** becomes inactive. Absolute time: number of seconds since January 1, 1970, 00:00:00 GMT.

#### Hint

- ROUTE a time value matching system clock to this field, such as output event from [TouchSensor](/x_ite/components/pointingdevicesensor/touchsensor/) touchTime or [TimeTrigger](/x_ite/components/eventutilities/timetrigger/) triggerTime.

#### Warnings

- Not supported in VRML97.
- Avoid setting any initial value in an X3D model since timestamps always vary at user runtime.

### SFTime [in, out] **pauseTime** 0 <small>(-∞,∞)</small>
{: #fields-pauseTime }

When time now \>= *pauseTime*, isPaused becomes true and **TimeSensor** becomes paused. Absolute time: number of seconds since January 1, 1970, 00:00:00 GMT.

#### Hint

- ROUTE a time value matching system clock to this field, such as output event from [TouchSensor](/x_ite/components/pointingdevicesensor/touchsensor/) touchTime or [TimeTrigger](/x_ite/components/eventutilities/timetrigger/) triggerTime.

#### Warnings

- Not supported in VRML97.
- Avoid setting any initial value in an X3D model since timestamps always vary at user runtime.

### SFTime [in, out] **stopTime** 0 <small>(-∞,∞)</small>
{: #fields-stopTime }

When *stopTime* becomes \<= time now, isActive becomes false and **TimeSensor** becomes inactive. Absolute time: number of seconds since January 1, 1970, 00:00:00 GMT.

#### Hint

- ROUTE a time value matching system clock to this field, such as output event from [TouchSensor](/x_ite/components/pointingdevicesensor/touchsensor/) touchTime or [TimeTrigger](/x_ite/components/eventutilities/timetrigger/) triggerTime.

#### Warnings

- An active **TimeSensor** node ignores set_cycleInterval and set_startTime events.
- An active **TimeSensor** node ignores set_stopTime event values less than or equal to startTime.
- Avoid setting any initial value in an X3D model since timestamps always vary at user runtime.

### SFBool [out] **isPaused**
{: #fields-isPaused }

*isPaused* true/false events are sent when **TimeSensor** is paused/resumed.

#### Warnings

- Not supported in VRML97.
- It is an error to define this transient outputOnly field in an X3D file, instead only use it a source for ROUTE events.

### SFBool [out] **isActive**
{: #fields-isActive }

*isActive* true/false events are sent when **TimeSensor** starts/stops running.

#### Warning

- It is an error to define this transient outputOnly field in an X3D file, instead only use it a source for ROUTE events.

### SFTime [out] **cycleTime**
{: #fields-cycleTime }

*cycleTime* sends a time outputOnly at startTime, and also at the beginning of each new cycle (useful for synchronization with other time-based objects).

#### Hints

- The first *cycleTime* event for a **TimeSensor** node can be used as an alarm (single pulse at a specified time).
- *cycleTime* is a nonnegative SFTime duration interval, not an absolute clock time.

#### Warning

- It is an error to define this transient outputOnly field in an X3D file, instead only use it a source for ROUTE events.

### SFBool [out] **cycleComplete**
{: #fields-cycleComplete }

*cycleComplete* sends a `true` value when a cycle is completed.

### SFTime [out] **cycleCompleteTime** <small class="blue">experimental</small>
{: #fields-cycleCompleteTime }

*cycleCompleteTime* sends the current time at the end of each cycle (useful for synchronization with other time-based objects).

### SFInt32 [out] **cycleCount** <small class="blue">experimental</small>
{: #fields-cycleCount }

*cycleCount* sends the number of completed cycles since **TimeSensor** activated/running.

### SFFloat [out] **fraction_changed** <small class="blue">experimental</small>
{: #fields-fraction_changed }

*fraction_changed* continuously sends value in range [0,1] showing time progress in the current cycle.

#### Warning

- It is an error to define this transient outputOnly field in an X3D file, instead only use it a source for ROUTE events.

### SFTime [out] **elapsedTime**
{: #fields-elapsedTime }

Current elapsed time since **TimeSensor** activated/running, cumulative in seconds, and not counting any paused time.

#### Hint

- *elapsedTime* is a nonnegative SFTime duration interval, not an absolute clock time.

#### Warnings

- Not supported in VRML97.
- It is an error to define this transient outputOnly field in an X3D file, instead only use it a source for ROUTE events.

### SFTime [out] **time**
{: #fields-time }

Time continuously sends the absolute *time* (value 0.0 matches 1 January 1970) in seconds for a given simulation tick.

#### Warning

- It is an error to define this transient outputOnly field in an X3D file, instead only use it a source for ROUTE events.

## Advice

### Hints

- In Interchange profile **TimeSensor** may be ignored if cycleInterval \< 0.01 second.
- [Event timing details are explained in X3D Specification 4.4.8.3 Execution model](https://www.web3d.org/specifications/X3Dv4/ISO-IEC19775-1v4-IS/Part01/concepts.html#ExecutionModel)
- [X3D Architecture 8 Time component](https://www.web3d.org/specifications/X3Dv4/ISO-IEC19775-1v4-IS/Part01/components/time.html)
- [Example scenes and authoring assets](https://www.web3d.org/x3d/content/examples/X3dForWebAuthors/Chapter07EventAnimationInterpolation)

## Example

<x3d-canvas class="buttons-br" src="https://create3000.github.io/media/examples/Time/TimeSensor/TimeSensor.x3d" contentScale="auto" update="auto">
  <img src="https://create3000.github.io/media/examples/Time/TimeSensor/screenshot.avif" alt="TimeSensor"/>
</x3d-canvas>

- [Download ZIP Archive](https://create3000.github.io/media/examples/Time/TimeSensor/TimeSensor.zip)
- [View Source in Playground](/x_ite/playground/?url=https://create3000.github.io/media/examples/Time/TimeSensor/TimeSensor.x3d)
{: .example-links }

## Browser Compatibility

| Castle Game Engine | FreeWRL | X_ITE X3D Browser | X3D-Edit | X3DOM |
|--------------------|---------|-------------------|----------|-------|
| <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> | <i class="fa-solid fa-circle-check green" title="Supported"></i> |
{: .browser-compatibility }

## See Also

- [X3D Specification of TimeSensor Node](https://www.web3d.org/documents/specifications/19775-1/V4.0/Part01/components/time.html#TimeSensor)
- [X_ITE VRML Viewer](/x_ite/tutorials/vrml-viewer/)
