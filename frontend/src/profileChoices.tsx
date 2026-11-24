import { Bike, Music, Palette, PartyPopper } from 'lucide-react'
import type { ReactNode } from 'react'
import type { components } from './api-types'

// The fixed onboarding choices (they reach the model prompt), shared by onboarding (AddLearner)
// and the grown-up's per-child editor (ProfileSettings).

export type Create = components['schemas']['LearnerCreate']
export type Friend = components['schemas']['FriendIn']

export type Tile<T extends string> = { id: T; ne: string; en: string; pic?: string; icon?: ReactNode }

export const pic = (noun: string) => `/api/pictures/ne/${noun}`

export const GENDERS: Tile<NonNullable<Create['gender']>>[] = [
  { id: 'boy', ne: 'छोरा', en: 'Boy' },
  { id: 'girl', ne: 'छोरी', en: 'Girl' },
  { id: 'unspecified', ne: 'नभन्ने', en: 'Prefer not to say' },
]
export const AGES: Tile<NonNullable<Create['age']>>[] = [
  { id: '4', ne: '४', en: '4' }, { id: '5', ne: '५', en: '5' }, { id: '6', ne: '६', en: '6' },
  { id: '7', ne: '७', en: '7' }, { id: '8', ne: '८', en: '8' }, { id: '9', ne: '९', en: '9' },
  { id: '10', ne: '१०+', en: '10+' },
]
export const LANGS: Tile<NonNullable<Create['languages']>>[] = [
  { id: 'ne', ne: 'नेपाली', en: 'Nepali' },
  { id: 'en', ne: 'अङ्ग्रेजी', en: 'English' },
  { id: 'both', ne: 'दुवै', en: 'Both' },
]
export const ANIMALS: Tile<Create['favorite_animal']>[] = [
  { id: 'goat', ne: 'बाख्रा', en: 'Goat', pic: pic('बाख्रा') },
  { id: 'cat', ne: 'बिरालो', en: 'Cat', pic: pic('बिरालो') },
  { id: 'dog', ne: 'कुकुर', en: 'Dog', pic: pic('कुकुर') },
  { id: 'hen', ne: 'कुखुरा', en: 'Hen', pic: pic('कुखुरा') },
  { id: 'cow', ne: 'गाई', en: 'Cow', pic: pic('गाई') },
  { id: 'buffalo', ne: 'भैंसी', en: 'Buffalo', pic: pic('भैंसी') },
  { id: 'bird', ne: 'चरा', en: 'Bird', pic: pic('चरा') },
  { id: 'yak', ne: 'याक', en: 'Yak', pic: pic('याक') },
]
export const FOODS: Tile<Create['favorite_food']>[] = [
  { id: 'dal_bhat', ne: 'दाल भात', en: 'Dal bhat', pic: pic('भात') },
  { id: 'momo', ne: 'मोमो', en: 'Momo', pic: pic('मोमो') },
  { id: 'roti', ne: 'रोटी', en: 'Roti', pic: pic('रोटी') },
  { id: 'mango', ne: 'आँप', en: 'Mango', pic: pic('आँप') },
  { id: 'banana', ne: 'केरा', en: 'Banana', pic: pic('केरा') },
  { id: 'milk', ne: 'दूध', en: 'Milk', pic: pic('दूध') },
  { id: 'corn', ne: 'मकै', en: 'Corn', pic: pic('मकै') },
  { id: 'egg', ne: 'अण्डा', en: 'Egg', pic: pic('अण्डा') },
]
export const ACTIVITIES: Tile<NonNullable<Create['activity']>>[] = [
  { id: 'kite', ne: 'चङ्गा उडाउने', en: 'Flying kites', pic: pic('चङ्गा') },
  { id: 'football', ne: 'फुटबल', en: 'Football', pic: pic('बल') },
  { id: 'dancing', ne: 'नाच्ने', en: 'Dancing', icon: <PartyPopper size={48} strokeWidth={1.5} /> },
  { id: 'drawing', ne: 'चित्र कोर्ने', en: 'Drawing', icon: <Palette size={48} strokeWidth={1.5} /> },
  { id: 'singing', ne: 'गीत गाउने', en: 'Singing', icon: <Music size={48} strokeWidth={1.5} /> },
  { id: 'cycling', ne: 'साइकल चलाउने', en: 'Cycling', icon: <Bike size={48} strokeWidth={1.5} /> },
]
export const SETTINGS: Tile<Create['setting']>[] = [
  { id: 'hills', ne: 'पहाड', en: 'Hills', pic: pic('पहाड') },
  { id: 'terai', ne: 'तराई', en: 'Terai', pic: pic('खेत') },
  { id: 'mountains', ne: 'हिमाल', en: 'Mountains', pic: pic('हिमाल') },
  { id: 'city', ne: 'सहर', en: 'City', pic: pic('बजार') },
]
export const BUDDIES: Tile<NonNullable<Create['buddy']>>[] = [
  { id: 'cat', ne: 'बिरालो', en: 'Cat', pic: pic('बिरालो') },
  { id: 'dog', ne: 'कुकुर', en: 'Dog', pic: pic('कुकुर') },
  { id: 'goat', ne: 'बाख्रा', en: 'Goat', pic: pic('बाख्रा') },
  { id: 'bird', ne: 'चरा', en: 'Bird', pic: pic('चरा') },
  { id: 'rabbit', ne: 'खरायो', en: 'Rabbit', pic: pic('खरायो') },
]
// The child's own picture (athena/profile.py AVATARS): 15 cartoon characters, static files.
const av = (id: string) => `/avatars/${id}.jpg`
export const AVATARS: Tile<NonNullable<Create['avatar']>>[] = [
  { id: 'unicorn', ne: 'युनिकर्न', en: 'Unicorn', pic: av('unicorn') },
  { id: 'frog', ne: 'भ्यागुतो', en: 'Frog', pic: av('frog') },
  { id: 'panda', ne: 'पान्डा', en: 'Panda', pic: av('panda') },
  { id: 'fox', ne: 'फ्याउरो', en: 'Fox', pic: av('fox') },
  { id: 'red_panda', ne: 'हाब्रे', en: 'Red panda', pic: av('red_panda') },
  { id: 'crocodile', ne: 'गोही', en: 'Crocodile', pic: av('crocodile') },
  { id: 'gorilla', ne: 'गोरिल्ला', en: 'Gorilla', pic: av('gorilla') },
  { id: 'whale', ne: 'ह्वेल', en: 'Whale', pic: av('whale') },
  { id: 'tiger', ne: 'बाघ', en: 'Tiger', pic: av('tiger') },
  { id: 'hippo', ne: 'हिप्पो', en: 'Hippo', pic: av('hippo') },
  { id: 'octopus', ne: 'अक्टोपस', en: 'Octopus', pic: av('octopus') },
  { id: 'rabbit', ne: 'खरायो', en: 'Rabbit', pic: av('rabbit') },
  { id: 'hen', ne: 'कुखुरा', en: 'Hen', pic: av('hen') },
  { id: 'monkey', ne: 'बाँदर', en: 'Monkey', pic: av('monkey') },
  { id: 'giraffe', ne: 'जिराफ', en: 'Giraffe', pic: av('giraffe') },
]
