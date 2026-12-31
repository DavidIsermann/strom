import grid from '../../src/paderborn/lake-relief.json'
import { water } from '../../src/paderborn/lakes.json'
import { createField as createLakeField } from '../../src/paderborn/lakeField'
import { passers } from '../../src/paderborn/lakeLife'
import { groundLevel } from '../../src/paderborn/lakeLife/ground'
import { createField } from '../../src/paderborn/field'
import { createLevel } from '../../src/paderborn/life'
import { dogs, plan } from '../../src/paderborn/life/people'
import type { Circuit } from '../../src/world/course'
import type { XYZ } from '../../src/world/path'
import type { Sweep } from './sweep'

/** Every walking segment with both turns, everybody who stands or sits, the dogs and their leads. */
export function paderbornVisitors(course: Circuit, sweep: Sweep) {
  const level = course.id === 'seentour' ? undefined : createLevel(course, createField(course))
  const pets = level ? dogs(level) : []
  const people = level ? plan(level) : passers(course, groundLevel(createLakeField(course, grid, water)))
  for (const dog of pets) people.push(dog.guest(0.67, 1.38, 0.8), dog.guest(-0.81, 2.25, -1.08))
  const counts = { walk: 0, run: 0, sit: 0, stand: 0, dogs: pets.length }
  for (const [index, person] of people.entries()) {
    counts[person.action]++
    let previous: XYZ = person
    for (const next of person.path?.length ? person.path : [person]) {
      sweep.walk('Paderborn · ' + person.action + ' ' + index, previous, next, 1.05, 2.2)
      previous = next
    }
  }
  for (const site of pets) {
    sweep.walk('Hund', site.guest(0, -0.7, 0), site, 1.05, 1.25)
    sweep.walk('Leine', site, site.guest(0.67, 1.38, 0), 0.45, 1.4)
  }
  return counts
}
