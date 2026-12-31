const googleAuth = window.supabase.createClient('https://cdmkzqvryqjqgwjcdnht.supabase.co', 'sb_publishable_vBCW5CX5y0ePXaFdpbvafQ_tQd3C38j', {
  auth: { flowType:'pkce', detectSessionInUrl:false, persistSession:true, autoRefreshToken:false }
});
window.ahaGoogleAuth = googleAuth;
