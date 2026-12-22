class CallPCM extends AudioWorkletProcessor{
 constructor(){
  super()
  this.phase=0;this.sum=0;this.count=0;this.pos=0;this.samples=new Int16Array(320)
 }
 process(inputs){
  const mic=inputs[0]?.[0]
  if(mic)for(const x of mic){
   this.phase+=16000;this.sum+=x;this.count++
   if(this.phase>=sampleRate){
    this.samples[this.pos++]=Math.round(32767*Math.max(-1,Math.min(1,this.sum/this.count)))
    this.phase-=sampleRate;this.count=0;this.sum=0
    if(this.pos===this.samples.length){
     this.port.postMessage(this.samples,[this.samples.buffer]);this.samples=new Int16Array(320);this.pos=0
    }
   }
  }
  return true
 }
}
registerProcessor('call-pcm',CallPCM)
