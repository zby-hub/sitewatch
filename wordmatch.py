"""Cached Aho-Corasick exact text matching for large Unicode word libraries."""
from collections import deque
from functools import lru_cache

class WordMatcher:
    def __init__(self,words):
        self.words=words;self.go=[{}];self.fail=[0];self.terminal=[-1];self.suffix=[0]
        for idx,word in enumerate(words):
            state=0
            for ch in word:
                child=self.go[state].get(ch)
                if child is None:
                    child=len(self.go);self.go[state][ch]=child;self.go.append({});self.fail.append(0);self.terminal.append(-1);self.suffix.append(0)
                state=child
            self.terminal[state]=idx
        q=deque(self.go[0].values())
        while q:
            state=q.popleft()
            for ch,child in self.go[state].items():
                fallback=self.fail[state]
                while fallback and ch not in self.go[fallback]:fallback=self.fail[fallback]
                self.fail[child]=self.go[fallback].get(ch,0)
                f=self.fail[child];self.suffix[child]=f if self.terminal[f]>=0 else self.suffix[f];q.append(child)
    def find(self,text):
        state=0;hits={}
        for pos,ch in enumerate(text):
            while state and ch not in self.go[state]:state=self.fail[state]
            state=self.go[state].get(ch,0);output=state
            while output:
                idx=self.terminal[output]
                if idx>=0:
                    start=pos-len(self.words[idx])+1
                    if idx not in hits:hits[idx]=[0,start,0]
                    item=hits[idx]
                    # Match str.count's non-overlapping count for each individual word.
                    if start>=item[2]:item[0]+=1;item[2]=pos+1
                output=self.suffix[output]
        return hits

@lru_cache(maxsize=2)
def compiled(words):return WordMatcher(words)

def exact_match_pages(pages,words,limit=500):
    words=tuple(dict.fromkeys(w for w in words if isinstance(w,str) and w))
    matcher=compiled(words);evidence=[];matched=0;distinct=set();occurrences=0
    for page in pages:
        text=page['text'];hits=matcher.find(text);matched+=len(hits);distinct.update(hits)
        for idx,(count,start,_) in sorted(hits.items()):
            occurrences+=count
            if len(evidence)<limit:evidence.append({'url':page['url'],'word':words[idx],'count':count,'context':text[max(0,start-60):start+len(words[idx])+60]})
    return {'hits':evidence,'matchedPageWordPairs':matched,'distinctWords':len(distinct),'totalOccurrences':occurrences,'evidenceTruncated':matched>limit,'dictionarySize':len(words),'algorithm':'Aho-Corasick / exact Unicode / case-sensitive'}

# Advanced mode uses the same trie and maps normalized matches back to original text.
import unicodedata,bisect,fnmatch

def normalized(text,options):
 output=[];starts=[];ends=[];i=0
 while i<len(text):
  begin=i;i+=1
  while i<len(text) and unicodedata.combining(text[i]):i+=1
  segment=text[begin:i]
  if options.get('nfkc'):segment=unicodedata.normalize('NFKC',segment)
  if options.get('ignoreCase'):segment=segment.casefold()
  for char in segment:
   category=unicodedata.category(char)
   if options.get('ignoreInvisible') and category=='Cf':continue
   if options.get('stripSeparators') and (category.startswith(('Z','P')) or char.isspace()):continue
   output.append(char);starts.append(begin);ends.append(i)
 return ''.join(output),starts,ends

def iter_matches(matcher,text):
 state=0
 for pos,char in enumerate(text):
  while state and char not in matcher.go[state]:state=matcher.fail[state]
  state=matcher.go[state].get(char,0);output=state
  while output:
   index=matcher.terminal[output]
   if index>=0:yield index,pos-len(matcher.words[index])+1,pos+1
   output=matcher.suffix[output]

def match_pages(pages,words,limit=500,options=None,whitelist='',aliases='',exclude_urls=''):
 options=options or {}
 if not any(options.values()) and not whitelist and not aliases and not exclude_urls:return exact_match_pages(pages,words,limit)
 words=list(dict.fromkeys(w for w in words if isinstance(w,str) and w));bound=set(words);mapping={};invalid_aliases=[]
 def add(term,canonical):
  value=normalized(term,options)[0]
  if value:mapping.setdefault(value,set()).add(canonical)
 for word in words:add(word,word)
 for entry in aliases.splitlines():
  if not entry.strip():continue
  left,sep,right=entry.partition('=>');left=left.strip();right=right.strip()
  if not sep or not left or right not in bound:invalid_aliases.append(entry[:200]);continue
  add(left,right)
 needles=tuple(mapping);matcher=compiled(needles)
 white=tuple(dict.fromkeys(normalized(x.strip(),options)[0] for x in whitelist.splitlines() if x.strip()));white=tuple(x for x in white if x)
 whitelist_matcher=compiled(white) if white else None
 evidence=[];occurrences=0;suppressed=0;distinct=set();pairs=0;excluded=0;scan_truncated=False
 for page in pages:
  if any(fnmatch.fnmatch(page['url'],pattern.strip()) or pattern.strip() in page['url'] for pattern in exclude_urls.splitlines() if pattern.strip()):excluded+=1;continue
  original=page['text'];text,starts,ends=normalized(original,options);white_ends=[0]*(len(text)+1)
  if whitelist_matcher:
   for count,(_,begin,end) in enumerate(iter_matches(whitelist_matcher,text)):
    if count>=200000:scan_truncated=True;break
    white_ends[begin]=max(white_ends[begin],end)
   maximum=0
   for index,value in enumerate(white_ends):maximum=max(maximum,value);white_ends[index]=maximum
  hits={};last_end={}
  for count,(index,begin,end) in enumerate(iter_matches(matcher,text)):
   if count>=200000:scan_truncated=True;break
   source_start=starts[begin];source_end=ends[end-1]
   for canonical in sorted(mapping[needles[index]]):
    if source_start<last_end.get(canonical,0):continue
    last_end[canonical]=source_end
    if white_ends[begin]>=end:suppressed+=1;continue
    if canonical not in hits:hits[canonical]=[0,source_start,source_end,original[source_start:source_end]]
    hits[canonical][0]+=1
  pairs+=len(hits);distinct.update(hits)
  for canonical,(count,begin,end,matched) in hits.items():
   occurrences+=count
   if len(evidence)<limit:evidence.append({'url':page['url'],'word':canonical,'matchedText':matched,'count':count,'start':begin,'end':end,'context':original[max(0,begin-60):min(len(original),end+60)],'normalized':True})
 return {'hits':evidence,'matchedPageWordPairs':pairs,'distinctWords':len(distinct),'totalOccurrences':occurrences,'suppressedOccurrences':suppressed,'excludedPages':excluded,'evidenceTruncated':pairs>limit,'scanTruncated':scan_truncated,'dictionarySize':len(words),'algorithm':'Aho-Corasick / normalized + original offsets / explicit aliases + phrase whitelist','normalization':options,'unboundAliases':invalid_aliases[:20],'countsAreLowerBounds':scan_truncated}
