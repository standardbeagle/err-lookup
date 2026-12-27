FIX TERMS: @JsonCreator; @JsonProperty

THE FIX IN WORDS:
Give the class a constructor without arguments; it can be private. Or keep your constructor and mark it: @JsonCreator in front of it and @JsonProperty("name") in front of each argument. A record needs neither.

CAUSE:
cause: Jackson makes an empty object first and then fills in the fields. as soon as you write a constructor with arguments, Java stops giving you the empty one
the words in the brackets matter. no Creators, like default constructor, exist: the class is the problem. although at least one Creator exists: Jackson found a constructor, but the JSON doesn't fit it

STORIES:
- text where an object belongs, "Ada" for a class with a name field, gives: although at least one Creator exists, no String-argument constructor. look at the JSON, not the class
- an inner class without static fails: non-static inner classes like this can only by instantiated using default, no-argument constructor. add static
- an interface or an abstract class gives the first message too. Jackson can't know which class you want, @JsonTypeInfo tells it
- a class whose only constructor takes one String gets the second message, at least one Creator exists, because Jackson takes that constructor for a way to read plain text
- an array where an object belongs has other words: Cannot deserialize value of type ... from Array value
