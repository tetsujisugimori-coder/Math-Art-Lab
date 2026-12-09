const frame = document.querySelector('#film-frame');
const still = document.querySelector('#film-still');
frame.addEventListener('change',()=>{
  still.src = `media/stills/${frame.value}.png`;
  still.alt = `光輪 ${frame.selectedOptions[0].textContent}`;
});
