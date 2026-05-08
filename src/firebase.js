import { initializeApp } from 'firebase/app'
import { getDatabase } from 'firebase/database'

const app = initializeApp({
  apiKey: 'AIzaSyB5kaWQwQcj6ACvODGXQUVdvIHOgNCaOYM',
  authDomain: 'cbl-cup.firebaseapp.com',
  databaseURL: 'https://cbl-cup-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'cbl-cup',
  storageBucket: 'cbl-cup.firebasestorage.app',
  messagingSenderId: '4232937634',
  appId: '1:4232937634:web:6e2dc20f252a62b8f197fb',
})

export const db = getDatabase(app)
