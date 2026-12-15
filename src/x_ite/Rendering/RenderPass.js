const RenderPass =
{
   // Bits
   NONE:             0b00,
   SCATTER_BIT:      0b01,
   TRANSMISSION_BIT: 0b10,
   // Keys
   RENDER_KEY:       Symbol (),
   SCATTER_KEY:      Symbol (),
   TRANSMISSION_KEY: Symbol (),
};

export default RenderPass;
