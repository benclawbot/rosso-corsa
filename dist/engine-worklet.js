import {EngineDSP} from './audio.js?v=6'
class RossoV8 extends AudioWorkletProcessor {
  constructor(){
    super()
    this.engine=new EngineDSP(sampleRate)
    this.port.onmessage=e=>this.engine.set(e.data)
  }
  process(_,outputs){
    this.engine.render(outputs[0][0],outputs[0][1])
    return true
  }
}
registerProcessor('rosso-v8',RossoV8)
