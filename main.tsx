import React from "react"
import {createRoot} from "react-dom/client"
async function update(){
const {matches:[{score}]}=await (await fetch('/api/matches')).json()
root.render(<main><h1>Krikbuzz Live</h1><p>Mumbai Tides vs Delhi Kites</p>{score.runs}/{score.wickets} · {score.overs} overs</main>)
}
const root=createRoot(document.getElementById('root')!)
void update()
setInterval(update,2500)
