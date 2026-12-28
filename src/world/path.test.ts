import {describe, expect, it} from 'vitest'
import {offset,Path} from './path'

const square = [{x:0,y:0,z:0},{x:0,y:0,z:100},{x:100,y:0,z:100},{x:100,y:0,z:0}]
describe('Route distance coordinates',()=>{
  it('wraps camera, wheel and HUD positions over consecutive laps',()=>{
    const loop=new Path(square)
    expect(loop.length).toBe(400)
    expect(loop.position(-10)).toEqual(loop.position(790))
    expect(loop.at(400)).toMatchObject({x:0,y:0,z:0})
    expect(loop.project({x:15,z:98})).toEqual({distance:115,separation:2})
    expect(offset(loop.at(45),2,3)).toEqual({x:-2,y:3,z:45})
  })
  it('clamps open paths and measures grade from the horizontal',()=>{
    const path=new Path([square[0],{...square[1],y:5}],false)
    expect(path.position(-2)).toEqual(square[0])
    expect(path.position(500).y).toBe(5)
    expect(path.grade(50)).toBeCloseTo(5,5)
  })
})
