export class JqError extends Error{constructor(v){super(typeof v==='string'?v:JSON.stringify(v));this.value=v}}
const fail=m=>{throw new JqError(m)};
const evaluationBudget = Symbol('evaluation budget');
const MAX_STEPS = 3e7;
function tick(env) {
  if (++env[evaluationBudget].steps > MAX_STEPS) {
    throw new Error('stopped: too much work (infinite loop?)');
  }
}
const isObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const truthy=v=>v!==null&&v!==false;
export const type=v=>v===null?'null':Array.isArray(v)?'array':typeof v==='object'?'object':typeof v;
const tojson=v=>JSON.stringify(v);
const tostr=v=>typeof v==='string'?v:tojson(v);
export const short=v=>{const s=tojson(v)??'null';return s.length>11?s.slice(0,10)+'...':s};
const desc=v=>`${type(v)} (${short(v)})`;
const setKey=(o,k,v)=>{if(k==='__proto__')Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true});else o[k]=v;return o};
const needStr=(x,m)=>typeof x==='string'?x:fail(m||`${desc(x)} is not a string`);
const needNum=(x,n)=>typeof x==='number'?x:fail(`${desc(x)} number required${n?' for '+n:''}`);
const arrOnly=(x,w)=>Array.isArray(x)?x:fail(`${desc(x)} cannot be ${w||'sorted, as it is not an array'}`);
const iterVals=x=>Array.isArray(x)?x:isObj(x)?Object.values(x):fail(`Cannot iterate over ${x===null?'null':desc(x)}`);

const ORD=v=>v===null?0:v===false?1:v===true?2:typeof v==='number'?3:typeof v==='string'?4:Array.isArray(v)?5:6;
function cmp(a,b){
  const oa=ORD(a),ob=ORD(b);if(oa!==ob)return oa-ob;
  if(oa===3||oa===4)return a<b?-1:a>b?1:0;
  if(oa===5){for(let i=0;i<Math.min(a.length,b.length);i++){const c=cmp(a[i],b[i]);if(c)return c}return a.length-b.length}
  if(oa===6){const ka=Object.keys(a).sort(),kb=Object.keys(b).sort();const c=cmp(ka,kb);if(c)return c;for(const k of ka){const d=cmp(a[k],b[k]);if(d)return d}}
  return 0;
}
const deepMerge=(a,b)=>{const o={...a};for(const k of Object.keys(b))setKey(o,k,isObj(o[k])&&isObj(b[k])?deepMerge(o[k],b[k]):b[k]);return o};
function plus(a,b){
  if(a===null)return b;if(b===null)return a;const ta=type(a);
  if(ta===type(b)){if(ta==='number'||ta==='string')return a+b;if(ta==='array')return a.concat(b);if(ta==='object')return{...a,...b}}
  fail(`${desc(a)} and ${desc(b)} cannot be added`);
}
function binop(op,a,b){
  switch(op){
    case '+':return plus(a,b);
    case '-':if(typeof a==='number'&&typeof b==='number')return a-b;
      if(Array.isArray(a)&&Array.isArray(b))return a.filter(x=>!b.some(y=>cmp(x,y)===0));
      fail(`${desc(a)} and ${desc(b)} cannot be subtracted`);
    case '*':if(typeof a==='number'&&typeof b==='number')return a*b;
      if(typeof a==='string'&&typeof b==='number'||typeof b==='string'&&typeof a==='number'){const[s,n]=typeof a==='string'?[a,b]:[b,a];return n<=0?null:s.repeat(Math.max(1,Math.ceil(n)))}
      if(isObj(a)&&isObj(b))return deepMerge(a,b);
      fail(`${desc(a)} and ${desc(b)} cannot be multiplied`);
    case '/':if(typeof a==='number'&&typeof b==='number'){if(b===0)fail(`${desc(a)} and ${desc(b)} cannot be divided because the divisor is zero`);return a/b}
      if(typeof a==='string'&&typeof b==='string')return a===''?[]:a.split(b);
      fail(`${desc(a)} and ${desc(b)} cannot be divided`);
    case '%':if(typeof a==='number'&&typeof b==='number'){const x=Math.trunc(a),y=Math.trunc(b);if(y===0)fail(`${desc(a)} and ${desc(b)} cannot be divided because the divisor is zero`);return x%y}
      fail(`${desc(a)} and ${desc(b)} cannot be divided`);
    case '==':return cmp(a,b)===0;case '!=':return cmp(a,b)!==0;
    case '<':return cmp(a,b)<0;case '<=':return cmp(a,b)<=0;case '>':return cmp(a,b)>0;case '>=':return cmp(a,b)>=0;
  }
}
function sliceIdx(len,s,e){
  if(s!==null&&typeof s!=='number'||e!==null&&typeof e!=='number')fail('Start and end indices of an array slice must be numbers');
  let a=s===null?0:Math.floor(s),b=e===null?len:Math.ceil(e);
  if(a<0)a=Math.max(0,len+a);if(b<0)b=Math.max(0,len+b);a=Math.min(a,len);b=Math.min(b,len);if(b<a)b=a;return[a,b];
}
function slice(t,s,e){
  if(t===null)return null;
  if(typeof t==='string'){const cs=[...t];const[a,b]=sliceIdx(cs.length,s,e);return cs.slice(a,b).join('')}
  if(Array.isArray(t)){const[a,b]=sliceIdx(t.length,s,e);return t.slice(a,b)}
  fail(`Cannot index ${type(t)} with object`);
}
function indices(x,i){
  if(x===null)return null;
  if(typeof x==='string'&&typeof i==='string'){if(!i)return null;const r=[];let p=x.indexOf(i);while(p>=0){r.push(p);p=x.indexOf(i,p+1)}return r}
  if(Array.isArray(x)&&Array.isArray(i)){if(!i.length)return null;const r=[];for(let p=0;p+i.length<=x.length;p++)if(i.every((v,j)=>cmp(v,x[p+j])===0))r.push(p);return r}
  if(Array.isArray(x)){const r=[];x.forEach((v,p)=>{if(cmp(v,i)===0)r.push(p)});return r}
  fail(`Cannot determine indices of ${short(i)} in ${type(x)}`);
}
function index(t,k){
  if(isObj(k)&&(t===null||typeof t==='string'||Array.isArray(t)))return slice(t,k.start??null,k.end??null);
  if(t===null&&(typeof k==='string'||typeof k==='number'||k===null))return null;
  if(isObj(t)&&typeof k==='string')return hasOwn(t,k)?t[k]:null;
  if(Array.isArray(t)&&typeof k==='number'){let i=Math.floor(k);if(i<0)i+=t.length;return i>=0&&i<t.length?t[i]:null}
  if(Array.isArray(t)&&Array.isArray(k))return indices(t,k);
  fail(`Cannot index ${type(t)} with ${typeof k==='string'?'"'+k+'"':type(k)}`);
}
function getpath(x,p){if(!Array.isArray(p))fail('Path must be specified as an array');let v=x;for(const k of p){if(v===null)return null;v=index(v,k)}return v}
function setpath(x,p,i,v){
  if(!Array.isArray(p))fail('Path must be specified as an array');
  if(i===p.length)return v;const k=p[i];
  if(typeof k==='string'){
    if(x!==null&&!isObj(x))fail(`Cannot index ${type(x)} with "${k}"`);
    const o=x===null?{}:{...x};return setKey(o,k,setpath(hasOwn(o,k)?o[k]:null,p,i+1,v));
  }
  if(typeof k==='number'){
    if(x!==null&&!Array.isArray(x))fail(`Cannot index ${type(x)} with number`);
    const a=x===null?[]:x.slice();let j=Math.floor(k);
    if(j<0){j+=a.length;if(j<0)fail('Out of bounds negative array index')}
    while(a.length<j)a.push(null);a[j]=setpath(j<a.length?a[j]:null,p,i+1,v);return a;
  }
  if(isObj(k)){
    const a=x===null?[]:x;if(!Array.isArray(a))fail(`Cannot update field at object index of ${type(x)}`);
    const[s,e]=sliceIdx(a.length,k.start??null,k.end??null);const nv=setpath(a.slice(s,e),p,i+1,v);
    if(!Array.isArray(nv))fail('A slice of an array can only be assigned another array');
    return[...a.slice(0,s),...nv,...a.slice(e)];
  }
  fail(`Invalid path component ${short(k)}`);
}
function delpath(x,p){
  if(!p.length)return null;if(x===null)return null;const k=p[0];
  if(p.length===1){
    if(typeof k==='string'){if(!isObj(x))fail(`Cannot delete field at object index of ${type(x)}`);const o={...x};delete o[k];return o}
    if(typeof k==='number'){if(!Array.isArray(x))fail(`Cannot delete field at index of ${type(x)}`);let j=Math.floor(k);if(j<0)j+=x.length;if(j<0||j>=x.length)return x;const a=x.slice();a.splice(j,1);return a}
    if(isObj(k)){if(!Array.isArray(x))fail(`Cannot delete slice of ${type(x)}`);const[s,e]=sliceIdx(x.length,k.start??null,k.end??null);return[...x.slice(0,s),...x.slice(e)]}
    fail(`Invalid path component ${short(k)}`);
  }
  const child=index(x,k);if(child===null)return x;
  return setpath(x,[k],0,delpath(child,p.slice(1)));
}
function delpaths(x, paths) {
  if (!Array.isArray(paths)) fail('Paths must be specified as an array');
  let previous;
  for (const path of paths.slice().sort((a, b) => cmp(b, a))) {
    if (previous && cmp(path, previous) === 0) continue;
    x = delpath(x, path);
    previous = path;
  }
  return x;
}
function* recurse(x,env){tick(env);yield x;if(Array.isArray(x))for(const c of x)yield* recurse(c,env);else if(isObj(x))for(const k of Object.keys(x))yield* recurse(x[k],env)}
function* recPaths(x,p,env){tick(env);yield[p,x];if(Array.isArray(x))for(let i=0;i<x.length;i++)yield* recPaths(x[i],[...p,i],env);else if(isObj(x))for(const k of Object.keys(x))yield* recPaths(x[k],[...p,k],env)}
function contains(a,b,inner){
  if(type(a)!==type(b)){if(inner)return false;fail(`${desc(a)} and ${desc(b)} cannot have their containment checked`)}
  if(isObj(b))return Object.keys(b).every(k=>hasOwn(a,k)&&contains(a[k],b[k],true));
  if(Array.isArray(b))return b.every(bv=>a.some(av=>contains(av,bv,true)));
  if(typeof b==='string')return a.includes(b);
  return cmp(a,b)===0;
}
const flatten=(a,d)=>{const o=[];for(const v of a){if(Array.isArray(v)&&d>0)o.push(...flatten(v,d-1));else o.push(v)}return o};
function b64enc(s){const by=new TextEncoder().encode(s);let bin='';for(const b of by)bin+=String.fromCharCode(b);return btoa(bin)}
function b64dec(s){let bin;try{bin=atob(s.replace(/=+$/,''))}catch(e){fail(`${short(s)} is not valid base64 data`)}return new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0)))}
function fmt(name,v){
  switch(name){
    case 'text':return tostr(v);
    case 'json':return tojson(v);
    case 'html':return tostr(v).replace(/[<>&'"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;'})[c]);
    case 'uri':return encodeURIComponent(tostr(v)).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
    case 'csv':return arrOnly(v,'csv-formatted, only an array can be').map(e=>typeof e==='number'?tojson(e):typeof e==='string'?'"'+e.replace(/"/g,'""')+'"':typeof e==='boolean'?String(e):e===null?'':fail(`${desc(e)} is not valid in a csv row`)).join(',');
    case 'tsv':return arrOnly(v,'tsv-formatted, only an array can be').map(e=>typeof e==='string'?e.replace(/\\/g,'\\\\').replace(/\t/g,'\\t').replace(/\n/g,'\\n').replace(/\r/g,'\\r'):e===null?'':typeof e==='object'?fail(`${desc(e)} is not valid in a tsv row`):tojson(e)).join('\t');
    case 'sh':{const q=e=>typeof e==='string'?"'"+e.replace(/'/g,"'\\''")+"'":typeof e==='object'&&e!==null?fail(`${desc(e)} can not be escaped for shell`):tojson(e);return Array.isArray(v)?v.map(q).join(' '):q(v)}
    case 'base64':return b64enc(tostr(v));
    case 'base64d':return b64dec(tostr(v));
  }
  fail(`${name} is not a valid format`);
}

/* ---------- lexer ---------- */
const OPS=['//=','|=','+=','-=','*=','/=','%=','==','!=','<=','>=','//','..','|',',','(',')','[',']','{','}',':',';','?','+','-','*','/','%','<','>','=','.'];
const ASSIGN=new Set(['=','|=','+=','-=','*=','/=','%=','//=']);
const CMP=new Set(['==','!=','<','<=','>','>=']);
const KW=new Set(['if','then','elif','else','end','as','reduce','foreach','try','catch','and','or','def','label','import','include']);
const ID=/[A-Za-z0-9_]/,IDS=/[A-Za-z_]/;
function lexStr(src,i){
  const parts=[];let buf='',j=i+1;const n=src.length;
  const map={n:'\n',t:'\t',r:'\r',b:'\b',f:'\f','"':'"','\\':'\\','/':'/'};
  while(j<n){
    const c=src[j];
    if(c==='"'){if(buf||!parts.length)parts.push(buf);return{parts,end:j+1}}
    if(c==='\\'){
      const e=src[j+1];
      if(e==='('){
        let d=1,k=j+2;
        while(k<n&&d>0){const ch=src[k];if(ch==='"'){k=lexStr(src,k).end;continue}if(ch==='(')d++;else if(ch===')')d--;k++}
        if(d)throw new SyntaxError('unterminated string interpolation');
        if(buf)parts.push(buf);buf='';parts.push(parse(src.slice(j+2,k-1)));j=k;continue;
      }
      if(e!==undefined&&hasOwn(map,e)){buf+=map[e];j+=2;continue}
      if(e==='u'){const h=src.slice(j+2,j+6);if(!/^[0-9a-fA-F]{4}$/.test(h))throw new SyntaxError('invalid \\u escape');buf+=String.fromCharCode(parseInt(h,16));j+=6;continue}
      throw new SyntaxError(`invalid escape "\\${e??''}" in string`);
    }
    buf+=c;j++;
  }
  throw new SyntaxError('unterminated string');
}
function lex(src){
  const out=[];let i=0;const n=src.length;
  const word=j=>{let k=j;while(k<n&&ID.test(src[k]))k++;return k};
  while(i<n){
    const c=src[i];
    if(/\s/.test(c)){i++;continue}
    if(c==='#'){while(i<n&&src[i]!=='\n')i++;continue}
    if(c==='"'){const r=lexStr(src,i);out.push({t:'str',parts:r.parts});i=r.end;continue}
    if(/[0-9]/.test(c)||(c==='.'&&/[0-9]/.test(src[i+1]||''))){
      const m=/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i));out.push({t:'num',v:Number(m[0])});i+=m[0].length;continue;
    }
    if(c==='.'&&IDS.test(src[i+1]||'')){const k=word(i+1);out.push({t:'field',v:src.slice(i+1,k)});i=k;continue}
    if(c==='$'&&IDS.test(src[i+1]||'')){const k=word(i+1);out.push({t:'var',v:src.slice(i+1,k)});i=k;continue}
    if(c==='@'&&/[A-Za-z]/.test(src[i+1]||'')){const k=word(i+1);out.push({t:'fmt',v:src.slice(i+1,k)});i=k;continue}
    if(IDS.test(c)){const k=word(i);out.push({t:'id',v:src.slice(i,k)});i=k;continue}
    const op=OPS.find(o=>src.startsWith(o,i));
    if(op){out.push({t:'op',v:op});i+=op.length;continue}
    throw new SyntaxError(`unexpected character "${c}"`);
  }
  return out;
}
const tokText=k=>k.t==='field'?'.'+k.v:k.t==='var'?'$'+k.v:k.t==='fmt'?'@'+k.v:k.t==='str'?'a string':String(k.v);
const strAst=tok=>tok.parts.every(p=>typeof p==='string')?{k:'lit',v:tok.parts.join('')}:{k:'str',parts:tok.parts};

/* ---------- parser ---------- */
class Parser{
  constructor(t){this.t=t;this.i=0}
  peek(){return this.t[this.i]}
  next(){return this.t[this.i++]}
  is(t){const k=this.t[this.i];return!!k&&k.t===t}
  isOp(v){const k=this.t[this.i];return!!k&&k.t==='op'&&k.v===v}
  kw(v){const k=this.t[this.i];return!!k&&k.t==='id'&&k.v===v}
  eat(v){if(!this.isOp(v))this.err(`expected "${v}"`);this.i++}
  eatKw(v){if(!this.kw(v))this.err(`expected "${v}"`);this.i++}
  err(m){const k=this.peek();throw new SyntaxError((m||'unexpected token')+(k?` near "${tokText(k)}"`:' at end of filter'))}
  pipe(){const l=this.comma();if(this.isOp('|')){this.i++;return{k:'pipe',l,r:this.pipe()}}return l}
  comma(){let l=this.alt();while(this.isOp(',')){this.i++;l={k:'comma',l,r:this.alt()}}return l}
  alt(){const l=this.assign();if(this.isOp('//')){this.i++;return{k:'alt',l,r:this.alt()}}return l}
  assign(){const l=this.or();const k=this.peek();if(k&&k.t==='op'&&ASSIGN.has(k.v)){this.i++;return{k:'assign',op:k.v,l,r:this.or()}}return l}
  or(){let l=this.and();while(this.kw('or')){this.i++;l={k:'or',l,r:this.and()}}return l}
  and(){let l=this.cmp();while(this.kw('and')){this.i++;l={k:'and',l,r:this.cmp()}}return l}
  cmp(){const l=this.add();const k=this.peek();if(k&&k.t==='op'&&CMP.has(k.v)){this.i++;return{k:'bin',op:k.v,l,r:this.add()}}return l}
  add(){let l=this.mul();while(this.isOp('+')||this.isOp('-')){const op=this.next().v;l={k:'bin',op,l,r:this.mul()}}return l}
  mul(){let l=this.unary();while(this.isOp('*')||this.isOp('/')||this.isOp('%')){const op=this.next().v;l={k:'bin',op,l,r:this.unary()}}return l}
  unary(){if(this.isOp('-')){this.i++;return{k:'neg',e:this.postfix()}}return this.postfix()}
  postfix(noAs){
    let e=this.primary();
    for(;;){
      if(this.is('field')){e={k:'index',t:e,key:{k:'lit',v:this.next().v}};continue}
      if(this.isOp('.')){const n=this.t[this.i+1];
        if(n&&n.t==='str'){this.i+=2;e={k:'index',t:e,key:strAst(n)};continue}
        if(n&&n.t==='op'&&n.v==='['){this.i++;continue}
        break}
      if(this.isOp('[')){e=this.bracket(e);continue}
      if(this.isOp('?')){this.i++;e={k:'try',body:e};continue}
      break;
    }
    if(!noAs&&this.kw('as')){this.i++;const pat=this.pattern();this.eat('|');return{k:'as',src:e,pat,body:this.pipe()}}
    return e;
  }
  bracket(t){
    this.eat('[');
    if(this.isOp(']')){this.i++;return{k:'iter',t}}
    if(this.isOp(':')){this.i++;const to=this.pipe();this.eat(']');return{k:'slice',t,from:null,to}}
    const a=this.pipe();
    if(this.isOp(':')){this.i++;const to=this.isOp(']')?null:this.pipe();this.eat(']');return{k:'slice',t,from:a,to}}
    this.eat(']');return{k:'index',t,key:a};
  }
  pattern(){
    if(this.is('var'))return{v:this.next().v};
    if(this.isOp('[')){this.i++;const arr=[];do{arr.push(this.pattern())}while(this.isOp(',')&&++this.i);this.eat(']');return{arr}}
    if(this.isOp('{')){
      this.i++;const obj=[];
      do{
        if(this.is('var')){const n=this.next().v;const en={k:{k:'lit',v:n},bindVar:n};if(this.isOp(':')){this.i++;en.p=this.pattern()}obj.push(en);continue}
        let k;
        if(this.is('id'))k={k:'lit',v:this.next().v};
        else if(this.is('str'))k=strAst(this.next());
        else if(this.isOp('(')){this.i++;k=this.pipe();this.eat(')')}
        else this.err('bad object pattern');
        this.eat(':');obj.push({k,p:this.pattern()});
      }while(this.isOp(',')&&++this.i);
      this.eat('}');return{obj};
    }
    this.err('expected $name or a destructuring pattern after "as"');
  }
  primary(){
    const k=this.next();
    if(!k){this.i--;this.err('incomplete filter,')}
    switch(k.t){
      case 'num':return{k:'lit',v:k.v};
      case 'str':return strAst(k);
      case 'fmt':if(this.is('str'))return{k:'str',parts:this.next().parts,f:k.v};return{k:'fmt',f:k.v};
      case 'field':return{k:'index',t:{k:'id'},key:{k:'lit',v:k.v}};
      case 'var':return{k:'var',name:k.v};
      case 'op':
        if(k.v==='.'){if(this.is('str'))return{k:'index',t:{k:'id'},key:strAst(this.next())};return{k:'id'}}
        if(k.v==='..')return{k:'recurse'};
        if(k.v==='('){const e=this.pipe();this.eat(')');return e}
        if(k.v==='['){if(this.isOp(']')){this.i++;return{k:'arr',e:null}}const e=this.pipe();this.eat(']');return{k:'arr',e}}
        if(k.v==='{')return this.object();
        break;
      case 'id':return this.ident(k.v);
    }
    this.i--;this.err();
  }
  ident(name){
    switch(name){
      case 'true':return{k:'lit',v:true};
      case 'false':return{k:'lit',v:false};
      case 'null':return{k:'lit',v:null};
      case 'if':{const c=this.pipe();this.eatKw('then');const t=this.pipe();return{k:'if',c,t,e:this.ifTail()}}
      case 'try':{const body=this.postfix(true);let c=null;if(this.kw('catch')){this.i++;c=this.postfix(true)}return{k:'try',body,c}}
      case 'reduce':{const src=this.postfix(true);this.eatKw('as');const pat=this.pattern();this.eat('(');const init=this.pipe();this.eat(';');const upd=this.pipe();this.eat(')');return{k:'reduce',src,pat,init,upd}}
      case 'foreach':{const src=this.postfix(true);this.eatKw('as');const pat=this.pattern();this.eat('(');const init=this.pipe();this.eat(';');const upd=this.pipe();let ext=null;if(this.isOp(';')){this.i++;ext=this.pipe()}this.eat(')');return{k:'foreach',src,pat,init,upd,ext}}
      case 'def':case 'label':case 'import':case 'include':this.i--;throw new SyntaxError(`"${name}" isn't supported in webjq`);
    }
    if(KW.has(name)){this.i--;this.err()}
    const args=[];
    if(this.isOp('(')){this.i++;do{args.push(this.pipe())}while(this.isOp(';')&&++this.i);this.eat(')')}
    if(!B[name+'/'+args.length])throw new SyntaxError(`${name}/${args.length} is not defined`);
    return{k:'call',name,args};
  }
  ifTail(){
    if(this.kw('elif')){this.i++;const c=this.pipe();this.eatKw('then');const t=this.pipe();return{k:'if',c,t,e:this.ifTail()}}
    if(this.kw('else')){this.i++;const e=this.pipe();this.eatKw('end');return e}
    this.eatKw('end');return null;
  }
  object(){
    const entries=[];
    if(this.isOp('}')){this.i++;return{k:'obj',entries}}
    do{
      const k=this.next();let key,val=null;
      if(k&&k.t==='var'){key={k:'lit',v:k.v};val={k:'var',name:k.v}}
      else if(k&&(k.t==='id'||k.t==='num'&&false))key={k:'lit',v:k.v};
      else if(k&&k.t==='str')key=strAst(k);
      else if(k&&k.t==='fmt'&&this.is('str'))key={k:'str',parts:this.next().parts,f:k.v};
      else if(k&&k.t==='op'&&k.v==='('){key=this.pipe();this.eat(')')}
      else{this.i--;this.err('bad object key')}
      if(this.isOp(':')){this.i++;val=this.objVal()}
      else if(!val){if(k.t==='op')this.err('expected ":" after computed key');val={k:'index',t:{k:'id'},key}}
      entries.push({k:key,v:val});
    }while(this.isOp(',')&&++this.i);
    this.eat('}');return{k:'obj',entries};
  }
  objVal(){let l=this.alt();while(this.isOp('|')){this.i++;l={k:'pipe',l,r:this.alt()}}return l}
}
export function parse(src){
  const p=new Parser(lex(src));
  if(!p.t.length)return{k:'id'};
  const a=p.pipe();if(p.i<p.t.length)p.err();return a;
}

/* ---------- evaluator ---------- */
function bind(pat,v,env,x){const e=Object.create(env);bindInto(pat,v,e,x);return e}
function bindInto(pat,v,e,x){
  if(pat.v!==undefined){e[pat.v]=v;return}
  if(pat.arr){if(v!==null&&!Array.isArray(v))fail(`Cannot index ${type(v)} with number`);pat.arr.forEach((p,i)=>bindInto(p,v===null?null:index(v,i),e,x));return}
  for(const en of pat.obj){
    let key;for(const kk of ev(en.k,x,e)){key=kk;break}
    if(typeof key!=='string')fail(`Cannot index ${type(v)} with ${type(key)}`);
    const sub=v===null?null:index(v,key);
    if(en.bindVar!==undefined)e[en.bindVar]=sub;
    if(en.p)bindInto(en.p,sub,e,x);
  }
}
function* strBuild(parts,i,acc,x,env,f){
  if(i===parts.length){yield acc;return}
  const p=parts[i];
  if(typeof p==='string'){yield* strBuild(parts,i+1,acc+p,x,env,f);return}
  for(const v of ev(p,x,env))yield* strBuild(parts,i+1,acc+(f?fmt(f,v):tostr(v)),x,env,f);
}
function* objBuild(es,i,acc,x,env){
  if(i===es.length){yield acc;return}
  const e=es[i];
  for(const k of ev(e.k,x,env)){
    if(typeof k!=='string')fail(`Object keys must be strings, got ${desc(k)}`);
    for(const v of ev(e.v,x,env))yield* objBuild(es,i+1,setKey({...acc},k,v),x,env);
  }
}
function* cart(args,x,env,i=0,acc=[]){
  if(i===args.length){yield acc;return}
  for(const v of ev(args[i],x,env))yield* cart(args,x,env,i+1,[...acc,v]);
}
function firstOf(g){for(const v of g)return{v};return null}
function update(x, lhs, filter, env) {
  let result = x;
  const deletions = [];
  for (const [path] of [...paths(lhs, x, env)]) {
    const output = firstOf(ev(filter, getpath(result, path), env));
    if (output) result = setpath(result, path, 0, output.v);
    else deletions.push(path);
  }
  // Keep array indices stable while the update filter visits the selected paths.
  return delpaths(result, deletions);
}
function* ev(a,x,env){
  tick(env);
  switch(a.k){
    case 'id':yield x;return;
    case 'lit':yield a.v;return;
    case 'recurse':yield* recurse(x,env);return;
    case 'pipe':for(const y of ev(a.l,x,env))yield* ev(a.r,y,env);return;
    case 'comma':yield* ev(a.l,x,env);yield* ev(a.r,x,env);return;
    case 'index':for(const k of ev(a.key,x,env))for(const t of ev(a.t,x,env))yield index(t,k);return;
    case 'slice':
      for(const to of a.to?ev(a.to,x,env):[null])for(const fr of a.from?ev(a.from,x,env):[null])
        for(const t of ev(a.t,x,env))yield slice(t,fr,to);
      return;
    case 'iter':for(const t of ev(a.t,x,env))yield* iterVals(t);return;
    case 'try':
      try{for(const v of ev(a.body,x,env))yield v}
      catch(e){if(!(e instanceof JqError))throw e;if(a.c)yield* ev(a.c,e.value,env)}
      return;
    case 'var':if(!(a.name in env))fail(`$${a.name} is not defined`);yield env[a.name];return;
    case 'arr':yield a.e?[...ev(a.e,x,env)]:[];return;
    case 'obj':yield* objBuild(a.entries,0,{},x,env);return;
    case 'str':yield* strBuild(a.parts,0,'',x,env,a.f);return;
    case 'fmt':yield fmt(a.f,x);return;
    case 'neg':for(const v of ev(a.e,x,env))yield typeof v==='number'?-v:fail(`${desc(v)} cannot be negated`);return;
    case 'bin':for(const r of ev(a.r,x,env))for(const l of ev(a.l,x,env))yield binop(a.op,l,r);return;
    case 'or':for(const l of ev(a.l,x,env)){if(truthy(l))yield true;else for(const r of ev(a.r,x,env))yield truthy(r)}return;
    case 'and':for(const l of ev(a.l,x,env)){if(!truthy(l))yield false;else for(const r of ev(a.r,x,env))yield truthy(r)}return;
    case 'alt': {
      let found = false;
      for (const value of ev(a.l, x, env)) {
        if (truthy(value)) {
          found = true;
          yield value;
        }
      }
      if (!found) yield* ev(a.r, x, env);
      return;
    }
    case 'if':for(const c of ev(a.c,x,env)){if(truthy(c))yield* ev(a.t,x,env);else if(a.e)yield* ev(a.e,x,env);else yield x}return;
    case 'as':for(const v of ev(a.src,x,env))yield* ev(a.body,x,bind(a.pat,v,env,x));return;
    case 'reduce':
      for(let acc of ev(a.init,x,env)){
        for(const v of ev(a.src,x,env)){let last=null;for(const r of ev(a.upd,acc,bind(a.pat,v,env,x)))last=r;acc=last}
        yield acc;
      }
      return;
    case 'foreach':
      for(let acc of ev(a.init,x,env)){
        for(const v of ev(a.src,x,env)){
          const e2=bind(a.pat,v,env,x);
          for(const r of ev(a.upd,acc,e2)){acc=r;if(a.ext)yield* ev(a.ext,r,e2);else yield r}
        }
      }
      return;
    case 'assign':{
      if(a.op==='|='){yield update(x,a.l,a.r,env);return}
      for(const rv of ev(a.r,x,env)){
        let res=x;
        for(const[p]of[...paths(a.l,x,env)]){
          const old=getpath(res,p);
          const nv=a.op==='='?rv:a.op==='//='?(truthy(old)?old:rv):binop(a.op.slice(0,-1),old,rv);
          res=setpath(res,p,0,nv);
        }
        yield res;
      }
      return;
    }
    case 'call':yield* B[a.name+'/'+a.args.length](x,a.args,env);return;
  }
  throw new Error('internal: unknown node '+a.k);
}
function badPath(a,x,env){const r=firstOf(ev(a,x,env));fail(`Invalid path expression with result ${r?short(r.v):'(none)'}`)}
function* paths(a,x,env){
  tick(env);
  switch(a.k){
    case 'id':yield[[],x];return;
    case 'recurse':yield* recPaths(x,[],env);return;
    case 'pipe':for(const[p,v]of paths(a.l,x,env))for(const[q,w]of paths(a.r,v,env))yield[p.concat(q),w];return;
    case 'comma':yield* paths(a.l,x,env);yield* paths(a.r,x,env);return;
    case 'index':for(const k of ev(a.key,x,env))for(const[p,t]of paths(a.t,x,env))yield[[...p,k],t===null?null:index(t,k)];return;
    case 'slice':
      for(const to of a.to?ev(a.to,x,env):[null])for(const fr of a.from?ev(a.from,x,env):[null])
        for(const[p,t]of paths(a.t,x,env))yield[[...p,{start:fr,end:to}],slice(t,fr,to)];
      return;
    case 'iter':
      for(const[p,t]of paths(a.t,x,env)){
        if(Array.isArray(t))for(let i=0;i<t.length;i++)yield[[...p,i],t[i]];
        else if(isObj(t))for(const k of Object.keys(t))yield[[...p,k],t[k]];
        else if(t!==null)fail(`Cannot iterate over ${desc(t)}`);
      }
      return;
    case 'try':try{for(const e of paths(a.body,x,env))yield e}catch(e){if(!(e instanceof JqError))throw e;if(a.c)yield* ev(a.c,e.value,env)}return;
    case 'if':for(const c of ev(a.c,x,env)){if(truthy(c))yield* paths(a.t,x,env);else if(a.e)yield* paths(a.e,x,env);else yield[[],x]}return;
    case 'alt': {
      let found = false;
      for (const entry of paths(a.l, x, env)) {
        if (truthy(entry[1])) {
          found = true;
          yield entry;
        }
      }
      if (!found) yield* paths(a.r, x, env);
      return;
    }
    case 'as':for(const v of ev(a.src,x,env))yield* paths(a.body,x,bind(a.pat,v,env,x));return;
    case 'lit':if(a.v===null){yield[[],null];return}break;
    case 'call':{
      const g=a.args;
      switch(a.name+'/'+g.length){
        case 'empty/0':return;
        case 'error/0':case 'error/1':yield* ev(a,x,env);return;
        case 'select/1':for(const r of ev(g[0],x,env))if(truthy(r))yield[[],x];return;
        case 'recurse/0':yield* recPaths(x,[],env);return;
        case 'recurse/1':{const go=function*(p,v){yield[p,v];for(const[q,w]of paths(g[0],v,env))yield* go(p.concat(q),w)};yield* go([],x);return}
        case 'first/0':yield[[0],index(x,0)];return;
        case 'last/0':yield[[-1],index(x,-1)];return;
        case 'first/1':for(const e of paths(g[0],x,env)){yield e;return}return;
        case 'last/1':{let l=null;for(const e of paths(g[0],x,env))l=e;if(l)yield l;return}
        case 'limit/2':for(const n of ev(g[0],x,env)){if(n<=0)continue;let c=0;for(const e of paths(g[1],x,env)){yield e;if(++c>=n)break}}return;
        case 'getpath/1':for(const p of ev(g[0],x,env)){let v=null;try{v=getpath(x,p)}catch(e){}yield[p,v]}return;
        case 'paths/0':case 'paths/1':case 'leaf_paths/0':break;
      }
    }
  }
  badPath(a,x,env);
}

/* ---------- regex helpers ---------- */
function groupNames(p){
  const names=[];let inCls=false;
  for(let i=0;i<p.length;i++){
    const c=p[i];
    if(c==='\\'){i++;continue}
    if(inCls){if(c===']')inCls=false;continue}
    if(c==='['){inCls=true;continue}
    if(c==='('){
      if(p[i+1]!=='?')names.push(null);
      else if(p[i+2]==='<'&&p[i+3]!=='='&&p[i+3]!=='!'){const m=/^\(\?<([A-Za-z_][A-Za-z0-9_]*)>/.exec(p.slice(i));if(m)names.push(m[1])}
    }
  }
  return names;
}
function mkre(re,flags,forceG){
  if(Array.isArray(re)){flags=re[1]??flags;re=re[0]}
  needStr(re,`${desc(re)} cannot be matched, as it is not a string`);
  if(flags!==null&&flags!==undefined)needStr(flags,`${desc(flags)} is not a string`);
  let pat=re,g=!!forceG,ign=false;const fl=new Set(['d']);
  for(const c of flags||''){
    if(c==='g')g=true;else if(c==='i')fl.add('i');else if(c==='s')fl.add('s');else if(c==='n')ign=true;
    else if(c==='x')pat=pat.replace(/\\#/g,'\u0000').replace(/#.*$/gm,'').replace(/\s+/g,'').replace(/\u0000/g,'\\#');
    else if(c==='l'||c==='p'){}else fail(`${flags} is not a valid modifier string`);
  }
  if(g)fl.add('g');
  let rx;try{rx=new RegExp(pat,[...fl].join(''))}catch(e){fail(`${re} (at offset 0) is not a valid regex: ${e.message}`)}
  return{rx,g,ign,names:groupNames(pat)};
}
function execAll(x,re,flags,forceG){
  needStr(x,`${desc(x)} cannot be matched, as it is not a string`);
  const R=mkre(re,flags,forceG);
  let ms=R.g?[...x.matchAll(R.rx)]:[R.rx.exec(x)].filter(Boolean);
  if(R.ign)ms=ms.filter(m=>m[0].length);
  return{ms,names:R.names};
}
const cpl=s=>[...s].length;
function toMatch(x,m,names){
  const cp=i=>cpl(x.slice(0,i));
  return{offset:cp(m.index),length:cpl(m[0]),string:m[0],captures:names.map((name,j)=>{
    const s=m[j+1],ix=m.indices&&m.indices[j+1];
    return{offset:ix?cp(ix[0]):-1,length:s==null?0:cpl(s),string:s==null?null:s,name};
  })};
}
const capObj=(m,names)=>{const o={};names.forEach((n,j)=>{if(n)setKey(o,n,m[j+1]??null)});return o};
function regexSplit(x,re,flags){
  const{ms}=execAll(x,re,flags,true);const out=[];let last=0;
  for(const m of ms){out.push(x.slice(last,m.index));last=m.index+m[0].length}
  out.push(x.slice(last));return out;
}

/* ---------- builtins ---------- */
const B={};
const D=(n,f)=>{B[n]=f};
const V=(n,f)=>{B[n]=function*(x,args,env){for(const vs of cart(args,x,env))yield f(x,...vs)}};
const S=(n,pred)=>D(n+'/0',function*(x){if(pred(x))yield x});
D('empty/0',function*(){});
D('error/0',function*(x){throw new JqError(x)});
V('error/1',(x,m)=>{throw new JqError(m)});
V('not/0',x=>!truthy(x));
V('length/0',x=>x===null?0:typeof x==='boolean'?fail(`boolean (${x}) has no length`):typeof x==='number'?Math.abs(x):typeof x==='string'?cpl(x):Array.isArray(x)?x.length:Object.keys(x).length);
V('utf8bytelength/0',x=>new TextEncoder().encode(needStr(x,`${desc(x)} only strings have UTF-8 byte length`)).length);
V('keys/0',x=>isObj(x)?Object.keys(x).sort():Array.isArray(x)?x.map((_,i)=>i):fail(`${desc(x)} has no keys`));
V('keys_unsorted/0',x=>isObj(x)?Object.keys(x):Array.isArray(x)?x.map((_,i)=>i):fail(`${desc(x)} has no keys`));
const hasK=(x,k)=>isObj(x)&&typeof k==='string'?hasOwn(x,k):Array.isArray(x)&&typeof k==='number'?k>=0&&k<x.length:fail(`Cannot check whether ${type(x)} has a ${type(k)} key`);
V('has/1',hasK);V('in/1',(x,o)=>hasK(o,x));
V('contains/1',(x,b)=>contains(x,b));V('inside/1',(x,b)=>contains(b,x));
V('add/0',x=>(x===null?[]:iterVals(x)).reduce((s,v)=>plus(s,v),null));
D('add/1',function*(x,[f],env){let s=null;for(const v of ev(f,x,env))s=plus(s,v);yield s});
V('any/0',x=>iterVals(x).some(truthy));V('all/0',x=>iterVals(x).every(truthy));
D('any/1',function*(x,[f],env){for(const v of iterVals(x))for(const r of ev(f,v,env))if(truthy(r)){yield true;return}yield false});
D('all/1',function*(x,[f],env){for(const v of iterVals(x))for(const r of ev(f,v,env))if(!truthy(r)){yield false;return}yield true});
D('any/2',function*(x,[g,c],env){for(const v of ev(g,x,env))for(const r of ev(c,v,env))if(truthy(r)){yield true;return}yield false});
D('all/2',function*(x,[g,c],env){for(const v of ev(g,x,env))for(const r of ev(c,v,env))if(!truthy(r)){yield false;return}yield true});
D('IN/1',function*(x,[s],env){for(const v of ev(s,x,env))if(cmp(v,x)===0){yield true;return}yield false});
V('flatten/0',x=>flatten(arrOnly(x,'flattened'),1e9));
V('flatten/1',(x,d)=>d<0?fail('flatten depth must not be negative'):flatten(arrOnly(x,'flattened'),d));
D('range/1',function*(x,[a],env){for(const n of ev(a,x,env))for(let i=0;i<n;i++){tick(env);yield i}});
D('range/2',function*(x,[a,b],env){for(const f of ev(a,x,env))for(const t of ev(b,x,env))for(let i=f;i<t;i++){tick(env);yield i}});
D('range/3',function*(x,[a,b,c],env){for(const f of ev(a,x,env))for(const t of ev(b,x,env))for(const s of ev(c,x,env)){if(s>0)for(let i=f;i<t;i+=s){tick(env);yield i}else if(s<0)for(let i=f;i>t;i+=s){tick(env);yield i}}});
const M={floor:Math.floor,ceil:Math.ceil,sqrt:Math.sqrt,fabs:Math.abs,abs:Math.abs,exp:Math.exp,exp2:v=>2**v,exp10:v=>10**v,log:Math.log,log2:Math.log2,log10:Math.log10,sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,trunc:Math.trunc,round:v=>Math.sign(v)*Math.round(Math.abs(v))};
for(const n in M)V(n+'/0',x=>M[n](needNum(x,n)));
V('pow/2',(x,a,b)=>Math.pow(needNum(a),needNum(b)));
V('log/1',(x,b)=>Math.log(needNum(x))/Math.log(needNum(b)));
V('infinite/0',()=>Infinity);V('nan/0',()=>NaN);
V('isinfinite/0',x=>needNum(x)===Infinity||x===-Infinity);V('isnan/0',x=>Number.isNaN(needNum(x)));V('isnormal/0',x=>Number.isFinite(needNum(x))&&x!==0);
V('tostring/0',tostr);
V('tonumber/0',x=>{if(typeof x==='number')return x;if(typeof x==='string'){const s=x.trim();const n=Number(s);if(s&&!Number.isNaN(n))return n}fail(`Cannot parse ${short(x)} as a number`)});
V('type/0',type);
V('tojson/0',tojson);
V('fromjson/0',x=>{needStr(x);try{return JSON.parse(x)}catch(e){fail(`${x} (while parsing '${x}')`)}});
V('toarray/0',x=>Array.isArray(x)?x:[x]);
V('reverse/0',x=>x===null?[]:typeof x==='string'?[...x].reverse().join(''):Array.isArray(x)?x.slice().reverse():fail(`Cannot reverse ${desc(x)}`));
const keyed=(a,f,env)=>arrOnly(a).map(v=>[[...ev(f,v,env)],v]).sort((p,q)=>cmp(p[0],q[0]));
const groups=(a,f,env)=>{const out=[];let prev;for(const[k,v]of keyed(a,f,env)){if(out.length&&cmp(prev,k)===0)out[out.length-1].push(v);else out.push([v]);prev=k}return out};
V('sort/0',x=>arrOnly(x).slice().sort(cmp));
D('sort_by/1',function*(x,[f],env){yield keyed(x,f,env).map(p=>p[1])});
D('group_by/1',function*(x,[f],env){yield groups(x,f,env)});
D('unique_by/1',function*(x,[f],env){yield groups(x,f,env).map(g=>g[0])});
V('unique/0',x=>{const s=arrOnly(x).slice().sort(cmp);return s.filter((v,i)=>!i||cmp(s[i-1],v)!==0)});
V('min/0',x=>arrOnly(x).reduce((m,v)=>m===undefined||cmp(v,m)<0?v:m,undefined)??null);
V('max/0',x=>arrOnly(x).reduce((m,v)=>m===undefined||cmp(v,m)>=0?v:m,undefined)??null);
D('min_by/1',function*(x,[f],env){const k=keyed(x,f,env);yield k.length?k[0][1]:null});
D('max_by/1',function*(x,[f],env){const k=keyed(x,f,env);yield k.length?k[k.length-1][1]:null});
const toEntries=x=>isObj(x)?Object.keys(x).map(k=>({key:k,value:x[k]})):Array.isArray(x)?x.map((value,key)=>({key,value})):fail(`${desc(x)} has no keys`);
const fromEntries=x=>{const o={};for(const e of iterVals(x)){
  if(!isObj(e))fail(`Cannot index ${type(e)} with "key"`);
  let k=null;for(const n of['key','k','name','Name','K','Key'])if(hasOwn(e,n)&&e[n]!==null&&e[n]!==false){k=e[n];break}
  if(k===null)for(const n of['key','k'])if(hasOwn(e,n)){k=e[n];break}
  const v=hasOwn(e,'value')?e.value:hasOwn(e,'v')?e.v:null;
  setKey(o,typeof k==='string'?k:tojson(k),v)}return o};
V('to_entries/0',toEntries);V('from_entries/0',fromEntries);
D('with_entries/1',function*(x,[f],env){const m=[];for(const e of toEntries(x))for(const r of ev(f,e,env))m.push(r);yield fromEntries(m)});
V('ascii_downcase/0',x=>needStr(x).replace(/[A-Z]/g,c=>c.toLowerCase()));
V('ascii_upcase/0',x=>needStr(x).replace(/[a-z]/g,c=>c.toUpperCase()));
V('ltrimstr/1',(x,s)=>typeof x==='string'&&typeof s==='string'&&s&&x.startsWith(s)?x.slice(s.length):x);
V('rtrimstr/1',(x,s)=>typeof x==='string'&&typeof s==='string'&&s&&x.endsWith(s)?x.slice(0,-s.length):x);
V('startswith/1',(x,s)=>typeof x==='string'&&typeof s==='string'?x.startsWith(s):fail('startswith() requires string inputs'));
V('endswith/1',(x,s)=>typeof x==='string'&&typeof s==='string'?x.endsWith(s):fail('endswith() requires string inputs'));
V('trim/0',x=>needStr(x,`${desc(x)} trim input must be a string`).trim());
V('ltrim/0',x=>needStr(x,`${desc(x)} trim input must be a string`).trimStart());
V('rtrim/0',x=>needStr(x,`${desc(x)} trim input must be a string`).trimEnd());
V('explode/0',x=>[...needStr(x)].map(c=>c.codePointAt(0)));
V('implode/0',x=>String.fromCodePoint(...arrOnly(x,'imploded')));
V('split/1',(x,s)=>typeof x==='string'&&typeof s==='string'?(x===''?[]:x.split(s)):fail('split input and separator must be strings'));
V('split/2',(x,re,fl)=>regexSplit(x,re,fl));
D('splits/1',function*(x,[r],env){for(const re of ev(r,x,env))yield* regexSplit(x,re,null)});
D('splits/2',function*(x,[r,f],env){for(const re of ev(r,x,env))for(const fl of ev(f,x,env))yield* regexSplit(x,re,fl)});
V('join/1',(x,s)=>iterVals(x).map(v=>v===null?'':typeof v==='string'?v:typeof v==='number'||typeof v==='boolean'?tojson(v):fail(`Cannot join with ${type(v)}`)).join(needStr(s)));
V('indices/1',indices);
V('index/1',(x,i)=>{const r=indices(x,i);return r&&r.length?r[0]:null});
V('rindex/1',(x,i)=>{const r=indices(x,i);return r&&r.length?r[r.length-1]:null});
V('test/1',(x,re)=>execAll(x,re,null).ms.length>0);
V('test/2',(x,re,fl)=>execAll(x,re,fl).ms.length>0);
const matchGen=function*(x,re,fl){const{ms,names}=execAll(x,re,fl);for(const m of ms)yield toMatch(x,m,names)};
const capGen=function*(x,re,fl){const{ms,names}=execAll(x,re,fl);for(const m of ms)yield capObj(m,names)};
const scanGen=function*(x,re,fl){const{ms}=execAll(x,re,fl,true);for(const m of ms)yield m.length>1?m.slice(1).map(v=>v??null):m[0]};
for(const[n,g]of[['match',matchGen],['capture',capGen],['scan',scanGen]]){
  D(n+'/1',function*(x,[r],env){for(const re of ev(r,x,env))yield* g(x,re,null)});
  D(n+'/2',function*(x,[r,f],env){for(const re of ev(r,x,env))for(const fl of ev(f,x,env))yield* g(x,re,fl)});
}
function* subImpl(x,[r,rep,f],env,global){
  needStr(x,`${desc(x)} cannot be matched, as it is not a string`);
  for(const re of ev(r,x,env))for(const fl of f?ev(f,x,env):[null]){
    const{ms,names}=execAll(x,re,(fl||'')+(global?'g':''));
    let out='',last=0;
    for(const m of ms){
      const got=firstOf(ev(rep,capObj(m,names),env));
      const s=got?got.v:'';if(typeof s!=='string')fail(`${desc(s)} cannot be added to a string`);
      out+=x.slice(last,m.index)+s;last=m.index+m[0].length;
    }
    yield out+x.slice(last);
  }
}
D('sub/2',function*(x,a,env){yield* subImpl(x,a,env,false)});D('sub/3',function*(x,a,env){yield* subImpl(x,a,env,false)});
D('gsub/2',function*(x,a,env){yield* subImpl(x,a,env,true)});D('gsub/3',function*(x,a,env){yield* subImpl(x,a,env,true)});
D('recurse/0',function*(x,args,env){yield* recurse(x,env)});
D('recurse/1',function*(x,[f],env){const go=function*(v){tick(env);yield v;for(const c of ev(f,v,env))yield* go(c)};yield* go(x)});
D('recurse/2',function*(x,[f,c],env){const go=function*(v){tick(env);yield v;for(const n of ev(f,v,env)){const ok=firstOf(ev(c,n,env));if(ok&&truthy(ok.v))yield* go(n)}};yield* go(x)});
D('path/1',function*(x,[f],env){for(const[p]of paths(f,x,env))yield p});
D('paths/0',function*(x,args,env){for(const[p]of recPaths(x,[],env))if(p.length)yield p});
D('paths/1',function*(x,[f],env){for(const[p,v]of recPaths(x,[],env))if(p.length)for(const r of ev(f,v,env))if(truthy(r))yield p});
D('leaf_paths/0',function*(x,args,env){for(const[p,v]of recPaths(x,[],env))if(p.length&&(v===null||typeof v!=='object'))yield p});
V('getpath/1',(x,p)=>{try{return getpath(x,p)}catch(e){if(x===null)return null;throw e}});
V('setpath/2',(x,p,v)=>setpath(x,p,0,v));
V('delpaths/1',(x,ps)=>delpaths(x,ps));
D('del/1',function*(x,[f],env){yield delpaths(x,[...paths(f,x,env)].map(e=>e[0]))});
D('pick/1',function*(x,[f],env){let o=null;for(const[p]of paths(f,x,env))o=setpath(o,p,0,getpath(x,p));yield o});
D('map/1',function*(x,[f],env){const o=[];for(const v of iterVals(x))for(const r of ev(f,v,env))o.push(r);yield o});
D('map_values/1',function*(x,[f],env){yield update(x,{k:'iter',t:{k:'id'}},f,env)});
D('select/1',function*(x,[f],env){for(const r of ev(f,x,env))if(truthy(r))yield x});
D('first/0',function*(x){yield index(x,0)});D('last/0',function*(x){yield index(x,-1)});
D('first/1',function*(x,[f],env){for(const v of ev(f,x,env)){yield v;return}});
D('last/1',function*(x,[f],env){let h=null;for(const v of ev(f,x,env))h={v};if(h)yield h.v});
D('nth/1',function*(x,[n],env){for(const i of ev(n,x,env))yield index(x,i)});
D('nth/2',function*(x,[n,f],env){for(const i of ev(n,x,env)){if(i<0)fail('Out of bounds negative array index');let c=0;for(const v of ev(f,x,env))if(c++===i){yield v;break}}});
D('limit/2',function*(x,[n,f],env){for(const k of ev(n,x,env)){if(k<=0)continue;let c=0;for(const v of ev(f,x,env)){yield v;if(++c>=k)break}}});
D('until/2',function*(x,[c,u],env){let v=x;for(;;){tick(env);const ok=firstOf(ev(c,v,env));if(ok&&truthy(ok.v)){yield v;return}const n=firstOf(ev(u,v,env));if(!n)return;v=n.v}});
D('while/2',function*(x,[c,u],env){const w=function*(v){tick(env);for(const r of ev(c,v,env))if(truthy(r)){yield v;for(const n of ev(u,v,env))yield* w(n)}};yield* w(x)});
D('repeat/1',function*(x,[f],env){const r=function*(v){tick(env);yield v;for(const n of ev(f,v,env))yield* r(n)};yield* r(x)});
D('isempty/1',function*(x,[f],env){for(const _ of ev(f,x,env)){yield false;return}yield true});
D('walk/1',function*(x,[f],env){
  const w=function*(v){
    let nv=v;
    if(Array.isArray(v)){nv=[];for(const c of v)for(const r of w(c))nv.push(r)}
    else if(isObj(v)){nv={};for(const k of Object.keys(v)){const g=firstOf(w(v[k]));if(g)setKey(nv,k,g.v)}}
    yield* ev(f,nv,env);
  };
  yield* w(x);
});
V('transpose/0',x=>{const a=arrOnly(x);const n=Math.max(0,...a.map(r=>arrOnly(r).length));return Array.from({length:n},(_,i)=>a.map(r=>i<r.length?r[i]:null))});
D('combinations/0',function*(x){const a=arrOnly(x);const go=function*(i,acc){if(i===a.length){yield acc;return}for(const v of iterVals(a[i]))yield* go(i+1,[...acc,v])};yield* go(0,[])});
const TF={nulls:v=>v===null,booleans:v=>typeof v==='boolean',numbers:v=>typeof v==='number',strings:v=>typeof v==='string',arrays:Array.isArray,objects:isObj,iterables:v=>v!==null&&typeof v==='object',scalars:v=>v===null||typeof v!=='object',values:v=>v!==null};
for(const n in TF)S(n,TF[n]);
V('env/0',()=>({}));
V('now/0',()=>Date.now()/1000);
V('todate/0',x=>new Date(needNum(x)*1000).toISOString().replace(/\.\d{3}Z$/,'Z'));
V('fromdate/0',x=>{const t=Date.parse(needStr(x));return Number.isNaN(t)?fail(`date "${x}" does not match format "%Y-%m-%dT%H:%M:%SZ"`):Math.floor(t/1000)});
D('debug/0',function*(x){console.log('["DEBUG:",'+tojson(x)+']');yield x});
V('input_filename/0',()=>null);

export function* evaluate(ast, inputs) {
  const env = Object.assign(Object.create(null), {
    ENV: {},
    [evaluationBudget]: { steps: 0 }
  });
  for (const input of inputs) yield* ev(ast, input, env);
}
