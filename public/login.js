const form=document.getElementById('loginForm');
const message=document.getElementById('loginMessage');
const button=document.getElementById('loginButton');

fetch('/api/auth/session',{credentials:'same-origin'})
  .then(response=>response.json())
  .then(state=>{if(!state.configured)message.textContent='Owner setup required: add APP_PASSWORD (at least 16 characters) to this Vercel project.';})
  .catch(()=>{message.textContent='Could not reach the workspace. Reload and try again.';});

form.addEventListener('submit',async event=>{
  event.preventDefault();
  message.textContent='';
  button.disabled=true;
  button.firstChild.textContent='Signing in… ';
  try{
    const response=await fetch('/api/auth/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:document.getElementById('password').value})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Sign-in failed.');
    location.replace('/');
  }catch(error){message.textContent=error.message;button.disabled=false;button.firstChild.textContent='Sign in ';}
});
